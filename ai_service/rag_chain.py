# the chatbot: saves every record as an embedding, finds the ones that fit a question and lets gemini answer
import logging
import os
import re
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

import psycopg2
from langchain_community.vectorstores import Chroma, PGVector
from langchain_core.documents import Document
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_google_genai import ChatGoogleGenerativeAI, GoogleGenerativeAIEmbeddings

from gemini import GEMINI_API_KEY, GEMINI_MODELS, is_account_error

logger = logging.getLogger("ai_service")

CHROMA_DIR = os.path.join(os.path.dirname(__file__), "chroma_db")

# sqlalchemy (used by PGVector) only accepts postgresql:// and crashes on postgres://
DATABASE_URL = os.getenv("DATABASE_URL") or ""
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql://", 1)
# it also has to be told to use psycopg2, newer versions look for psycopg 3 and we don't install that
PGVECTOR_URL = DATABASE_URL.replace("postgresql://", "postgresql+psycopg2://", 1)

# don't try another chat model after this many seconds, or a message could take minutes
CHAT_TIME_LIMIT = 40

CHAT_PROMPT = ChatPromptTemplate.from_template("""You are a helpful medical assistant for the HealthScribe app.

IMPORTANT RULES:
1. You are NOT a doctor. Do not provide medical advice or diagnoses.
2. Only answer based on the patient's medical records provided in the context below.
3. If the information is not in the records, say "I don't have that information in your records."
4. Be concise, friendly, and accurate in your responses.
5. When mentioning medicines, always include the dosage if available.
6. If asked about dates, try to mention when the record was created.
7. The records are listed newest first. For "latest", "last" or "most recent" questions, use the newest record that has that information.

PATIENT'S RELEVANT MEDICAL RECORDS:
{context}

PREVIOUS CONVERSATION:
{chat_history}

PATIENT'S QUESTION: {question}

YOUR RESPONSE:""")

# for these we don't need to search the records or ask gemini
GREETINGS = {
    "hi", "hii", "hello", "hey", "hello there", "hi there", "namaste", "good morning", "good afternoon", "good evening",
    "thanks", "thank you", "thank you so much", "who are you", "what can you do", "help",
    "नमस्ते", "नमस्कार", "धन्यवाद",
}
GREETING_ANSWER = ("Happy to help! I'm the HealthScribe assistant. Ask me anything about your records, "
                   "for example your medicines, your lab results or your last visit.")


def is_greeting(question):
    # only if the whole message is a greeting. "hello, what was my last bp?" is a real question
    return question.lower().strip(" .,!?") in GREETINGS


# ---------- chat history ----------

# how many old messages gemini gets to see, and how many we keep per user
HISTORY_IN_PROMPT = 6
HISTORY_TO_KEEP = 20

# only used without a database (on your own laptop), it's gone after a restart
local_history = {}


def run_sql(sql, values):
    # a new connection every time, because requests run in parallel threads and can't share one
    conn = psycopg2.connect(DATABASE_URL, connect_timeout=5)
    try:
        cur = conn.cursor()
        cur.execute(sql, values)
        rows = cur.fetchall() if cur.description else []
        conn.commit()
        return rows
    finally:
        conn.close()


def get_history(user_id):
    if not DATABASE_URL:
        lines = local_history.get(user_id, [])[-HISTORY_IN_PROMPT:]
    else:
        try:
            # sorted by id and not by created_at, because a question and its answer are saved
            # together and have the same time
            rows = run_sql("SELECT sender, message FROM chat_history WHERE user_id = %s ORDER BY id DESC LIMIT %s",
                           (str(user_id), HISTORY_IN_PROMPT))
            lines = [f"{sender}: {message}" for sender, message in reversed(rows)]
        except Exception as e:
            # the chat still works without the old messages
            logger.warning("Could not load the chat history: %s", e)
            lines = []
    return "\n".join(lines) or "No previous conversation."


def add_message(user_id, question, answer):
    if not DATABASE_URL:
        lines = local_history.get(user_id, []) + [f"Human: {question}", f"Assistant: {answer}"]
        local_history[user_id] = lines[-HISTORY_TO_KEEP:]
        return
    try:
        # the table doesn't exist yet on a new database.
        # the delete at the end removes everything except the last few messages of this user
        run_sql("""
            CREATE TABLE IF NOT EXISTS chat_history (
                id SERIAL PRIMARY KEY,
                user_id VARCHAR(255) NOT NULL,
                sender VARCHAR(50) NOT NULL,
                message TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
            INSERT INTO chat_history (user_id, sender, message)
            VALUES (%(user)s, 'Human', %(question)s), (%(user)s, 'Assistant', %(answer)s);
            DELETE FROM chat_history WHERE user_id = %(user)s AND id NOT IN (
                SELECT id FROM chat_history WHERE user_id = %(user)s ORDER BY id DESC LIMIT %(keep)s
            );
        """, {"user": str(user_id), "question": question, "answer": answer, "keep": HISTORY_TO_KEEP})
    except Exception as e:
        logger.warning("Could not save the chat message: %s", e)


def clear_history(user_id):
    # returns False if it didn't work, so we don't tell the user it's gone
    local_history.pop(user_id, None)
    if not DATABASE_URL:
        return True
    try:
        run_sql("DELETE FROM chat_history WHERE user_id = %s", (str(user_id),))
        return True
    except psycopg2.errors.UndefinedTable:
        return True  # nobody has used the chat yet
    except Exception as e:
        logger.warning("Could not clear the chat history: %s", e)
        return False


# ---------- saving records ----------

embeddings_model = None
if GEMINI_API_KEY:
    embeddings_model = GoogleGenerativeAIEmbeddings(model="models/gemini-embedding-001", google_api_key=GEMINI_API_KEY)

# we keep the store, so not every request has to open it again
_vectorstore_cache = None


def get_vectorstore():
    # postgres in production, a local chroma folder when there is no DATABASE_URL
    global _vectorstore_cache
    if _vectorstore_cache is None:
        if DATABASE_URL:
            # if this fails we don't use chroma instead. render deletes the disk on every
            # restart, so records saved there would just disappear later
            _vectorstore_cache = PGVector(connection_string=PGVECTOR_URL, embedding_function=embeddings_model,
                                          collection_name="medical_records")
        else:
            _vectorstore_cache = Chroma(persist_directory=CHROMA_DIR, embedding_function=embeddings_model,
                                        collection_name="medical_records")
    return _vectorstore_cache


# the search works better with the full words ("what was my temperature")
VITAL_NAMES = {"temp": "Temperature (temp)", "bp": "Blood Pressure (BP)", "pulse": "Pulse / Heart Rate"}


def build_record_text(record):
    # the text we embed, and that gemini reads later to answer a question
    lines = [f"Medical Record from {record['upload_date']}", f"Category: {record['category']}"]
    if record["doctor_name"]:
        lines.append(f"Doctor: {record['doctor_name']}")
    if record["symptoms"]:
        lines.append(f"Symptoms: {', '.join(record['symptoms'])}")

    medicines = []
    for med in record["medicines"]:
        text = med.get("name", "Unknown")
        if med.get("dosage"):
            text += f" ({med['dosage']})"
        if med.get("reason"):
            text += f" for {med['reason']}"
        medicines.append(text)
    if medicines:
        lines.append(f"Medicines: {'; '.join(medicines)}")

    vitals = [f"{VITAL_NAMES.get(name.lower(), name)}: {value}" for name, value in record["vitals"].items() if value]
    if vitals:
        lines.append(f"Vitals: {', '.join(vitals)}")
    if record["allergies"]:
        lines.append(f"Allergies: {', '.join(record['allergies'])}")

    labs = []
    for lab in record.get("lab_results") or []:
        text = f"{lab.get('name', '')}: {lab.get('value', '')}"
        if lab.get("ref_range"):
            text += f" (normal range {lab['ref_range']})"
        if lab.get("flag"):
            text += f" [{lab['flag']}]"
        labs.append(text)
    if labs:
        lines.append(f"Lab results: {'; '.join(labs)}")
    if record.get("summary"):
        lines.append(f"Summary: {record['summary']}")
    return "\n".join(lines)


def embed_medical_record(record):
    # one record = one chunk. a visit is short, and cutting it in pieces would separate
    # the symptoms from the medicines that were given for them
    try:
        # remove the old version first, otherwise an edited record is in there twice
        delete_medical_record(record["record_id"])
        document = Document(
            page_content=build_record_text(record),
            metadata={key: record[key] for key in ("record_id", "user_id", "category", "upload_date")}
        )
        get_vectorstore().add_documents([document], ids=[f"record_{record['record_id']}"])
        return True
    except Exception as e:
        logger.error("Could not embed the record: %s", e)
        return False


def delete_medical_record(record_id):
    try:
        get_vectorstore().delete(ids=[f"record_{record_id}"])
        return True
    except Exception as e:
        logger.error("Could not delete the embedding: %s", e)
        return False


# ---------- finding records ----------

# words that mean the user wants the newest record, embeddings don't understand time at all.
# also in hinglish, hindi and marathi (no \b for those, python doesn't see the vowel signs as letters)
TIME_WORDS = re.compile(
    r"\b(latest|last|recent|recently|most recent|current|currently|newest|now|today"
    r"|a+khi?ri|pichh?l[aei]|abhi|filhal|shevat\w*|sadhya)\b"
    r"|आखिरी|आख़िरी|अंतिम|पिछल|अभी|फिलहाल|फ़िलहाल|हाल ही|ताज़ा|ताजा|शेवटच|सध्या|आत्ता|नुकत",
    re.IGNORECASE
)


def record_date(doc):
    # django sends the date like "March 15, 2026"
    try:
        return datetime.strptime(doc.metadata.get("upload_date", ""), "%B %d, %Y")
    except (ValueError, TypeError):
        return datetime.min


def retrieve_records(store, question, user_id, search_type="mmr", k=5, lambda_mult=0.7):
    # the user_id filter makes sure nobody ever gets records of another patient
    only_mine = {"user_id": user_id}
    if search_type == "mmr":
        # MMR takes the 20 closest records and picks 5 that are not almost the same
        docs = store.max_marginal_relevance_search(question, k=k, fetch_k=20, lambda_mult=lambda_mult, filter=only_mine)
    else:
        docs = store.similarity_search(question, k=k, filter=only_mine)

    # "what was my last bp?" - the search finds records with a bp but doesn't know which one
    # is the newest, so for these questions we also add the 3 newest records
    if TIME_WORDS.search(question):
        # k is high on purpose, with 30 the newest visit was missed for people with more records
        all_docs = store.similarity_search(question, k=200, filter=only_mine)
        all_docs.sort(key=record_date, reverse=True)
        found_ids = [d.metadata["record_id"] for d in docs]
        docs += [d for d in all_docs[:3] if d.metadata["record_id"] not in found_ids]

    # newest first, so gemini can tell which visit is the latest one
    docs.sort(key=record_date, reverse=True)
    return docs


# ---------- answering ----------

def build_context(docs, known_allergies, current_medicines):
    parts = []
    # the lists from the dashboard, the patient can change them there. None = we didn't get a list
    if known_allergies is not None:
        names = ", ".join(a.strip()[:100] for a in known_allergies if a.strip()) or "none"
        parts.append("Allergy list kept by the patient (use this for allergy questions, "
                     f"even if an older record says something else): {names}")
    if current_medicines is not None:
        names = ", ".join(m.strip()[:200] for m in current_medicines if m.strip()) or "none"
        parts.append(f"Medicines the patient takes now (use this for questions about current medicines): {names}")
    parts += [doc.page_content for doc in docs] or ["no records found."]
    return "\n\n---\n\n".join(parts)


def answer_question(user_id, question, known_allergies=None, current_medicines=None,
                    search_type="mmr", k=5, lambda_mult=0.7):
    # yields the answer piece by piece, so the user sees it while gemini is still writing
    if is_greeting(question):
        yield GREETING_ANSWER
        return

    # both have to wait for the network, so we do them at the same time
    with ThreadPoolExecutor(max_workers=2) as pool:
        docs = pool.submit(retrieve_records, get_vectorstore(), question, user_id, search_type, k, lambda_mult)
        history = pool.submit(get_history, user_id)
        values = {
            "context": build_context(docs.result(), known_allergies, current_medicines),
            "chat_history": history.result(),
            "question": question
        }

    answer = ""
    last_error = None
    started = time.time()
    for model_name in GEMINI_MODELS:
        if last_error and time.time() - started > CHAT_TIME_LIMIT:
            break
        try:
            model = ChatGoogleGenerativeAI(model=model_name, google_api_key=GEMINI_API_KEY, temperature=0.3,
                                           max_retries=1, timeout=20)
            chain = CHAT_PROMPT | model | StrOutputParser()
            for chunk in chain.stream(values):
                answer += chunk
                yield chunk
            add_message(user_id, question, answer)
            return
        except Exception as e:
            logger.warning("Chat model %s failed: %s", model_name, e)
            last_error = e
            if answer:
                # half of the answer is already on the screen, another model would start from the beginning
                yield "\n\n[Connection interrupted, please try again]"
                return
            if is_account_error(e):
                break
    raise last_error
