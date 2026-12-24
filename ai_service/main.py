# the AI service: reads documents, answers questions about the records and explains drug clashes
import json
import logging
import os
import secrets
import threading

import jwt
from fastapi import Depends, FastAPI, File, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from extraction import SARVAM_API_KEY, read_document, read_recording
from file_types import MAX_UPLOAD_SIZE, MB, SIZE_LIMITS, UnsupportedFile, detect_file, prepare_for_gemini
from gemini import GEMINI_API_KEY, GEMINI_MODELS, ask_gemini, friendly_error, is_account_error, is_quota_error
from rag_chain import answer_question, clear_history, delete_medical_record, embed_medical_record

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("ai_service")

# same value as SECRET_KEY in the django backend - used to check the user's login token
JWT_SECRET_KEY = (os.getenv("JWT_SECRET_KEY") or "").strip()
# shared secret so only our django backend can call the internal endpoints
INTERNAL_API_KEY = (os.getenv("INTERNAL_API_KEY") or "").strip()

if not JWT_SECRET_KEY:
    logger.warning("JWT_SECRET_KEY not found - chat / extraction will reject every request.")
if not INTERNAL_API_KEY:
    logger.warning("INTERNAL_API_KEY not found - django won't be able to embed or delete records.")


# ---------- who is calling? ----------

def read_user_id_from_token(request: Request):
    # gets the user id out of the django login token, or None if the token is missing / wrong / expired
    auth_header = request.headers.get("Authorization", "")
    if not JWT_SECRET_KEY or not auth_header.startswith("Bearer "):
        return None
    try:
        payload = jwt.decode(auth_header[len("Bearer "):].strip(), JWT_SECRET_KEY, algorithms=["HS256"])
        # refresh tokens are signed with the same key, only accept access tokens
        if payload.get("token_type") != "access":
            return None
        return int(payload.get("user_id"))
    except (jwt.InvalidTokenError, TypeError, ValueError):
        return None


def get_current_user_id(request: Request):
    # every endpoint the frontend calls uses this. we take the user from the token and never from
    # the request body, otherwise anyone could read someone else's records by changing user_id
    user_id = read_user_id_from_token(request)
    if user_id is None:
        raise HTTPException(status_code=401, detail="Please log in again.")
    return user_id


def require_internal_key(request: Request):
    # for the endpoints that only django should call
    key = request.headers.get("X-Internal-Key", "")
    if not INTERNAL_API_KEY or not secrets.compare_digest(key.encode(), INTERNAL_API_KEY.encode()):
        raise HTTPException(status_code=403, detail="Not allowed.")


def rate_limit_key(request: Request):
    # the limit counts per user. the ip doesn't work well on render, requests come through their proxy
    user_id = read_user_id_from_token(request)
    return f"user-{user_id}" if user_id is not None else get_remote_address(request)


limiter = Limiter(key_func=rate_limit_key)
app = FastAPI()
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)


@app.middleware("http")
async def check_upload_early(request: Request, call_next):
    # fastapi saves the whole upload before it runs our login check, so without this anyone
    # could keep sending us huge files. here we can say no before the file is read.
    # (this has to stay above the CORS middleware, or the browser hides our error message)
    if request.url.path == "/extract_data" and request.method == "POST":
        if read_user_id_from_token(request) is None:
            return JSONResponse({"detail": "Please log in again."}, status_code=401)
        length = request.headers.get("content-length", "")
        if not length.isdigit():
            return JSONResponse({"detail": "Upload size is missing."}, status_code=411)
        # a bit extra for the form data around the file
        if int(length) > MAX_UPLOAD_SIZE + MB:
            return JSONResponse({"detail": f"File too large. Max {MAX_UPLOAD_SIZE // MB} MB."}, status_code=413)
    return await call_next(request)


# any website can call us, but without cookies. the login token is in the Authorization header
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=False, allow_methods=["*"], allow_headers=["*"])


# ---------- request bodies ----------

class EmbedRecordRequest(BaseModel):
    record_id: int
    user_id: int
    category: str = ""
    doctor_name: str = ""
    upload_date: str = ""
    symptoms: list[str] = []
    medicines: list[dict] = []
    vitals: dict[str, str] = {}
    allergies: list[str] = []
    lab_results: list[dict] = []
    summary: str = ""


class DeleteRecordRequest(BaseModel):
    record_id: int


class ExplainInteractionRequest(BaseModel):
    drug_a: str = Field(max_length=255)
    drug_b: str = Field(max_length=255)
    level: str = Field(default="", max_length=20)


class ChatRequest(BaseModel):
    query: str = Field(max_length=2000)
    # both come from the dashboard, they are newer than what the records say
    known_allergies: list[str] | None = Field(default=None, max_length=100)
    current_medicines: list[str] | None = Field(default=None, max_length=100)


# ---------- endpoints ----------
# they are plain "def" and not "async def" on purpose. they wait for gemini, and inside an async def
# that would freeze the server for everyone else. fastapi runs plain def endpoints in threads

def ai_error_response(e, message):
    status = 500
    if is_quota_error(e):
        status = 429
    elif is_account_error(e):
        status = 503
    return HTTPException(status_code=status, detail=friendly_error(e, message))


@app.api_route("/", methods=["GET", "HEAD"])
@app.api_route("/health", methods=["GET", "HEAD"])
@limiter.exempt
def health_check():
    return {
        "status": "ok",
        "service": "ai_service",
        "sarvam_configured": bool(SARVAM_API_KEY),
        "gemini_configured": bool(GEMINI_API_KEY),
        "fallback_models": GEMINI_MODELS,
    }


# only convert one file at a time, opening big scans needs a lot of memory
convert_lock = threading.Lock()


@app.post("/extract_data", dependencies=[Depends(get_current_user_id)])
@limiter.limit("5/minute")
def extract_data(request: Request, uploaded_file: UploadFile = File(...), engine: str = "gemini", language: str = "hi-IN"):
    # reads a photo, pdf, office file, text, scan or recording and returns the medical data in it.
    #   engine=gemini -> gemini reads the file directly (fast, good for english)
    #   engine=hybrid -> sarvam reads the text first (made for indian scripts), then gemini gets both
    # language is only used by sarvam, e.g. hi-IN, mr-IN, en-IN
    file = uploaded_file.file
    filename = uploaded_file.filename or ""
    if not uploaded_file.size:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if not GEMINI_API_KEY:
        raise HTTPException(status_code=503, detail="AI service is not configured.")

    try:
        kind, file_type = detect_file(file, filename, uploaded_file.content_type)
        if uploaded_file.size > SIZE_LIMITS[kind]:
            raise HTTPException(status_code=413, detail=f"File too large. Max {SIZE_LIMITS[kind] // MB} MB for this type of file.")

        if kind in ("audio", "video"):
            result = read_recording(file, file_type)
        else:
            with convert_lock:
                parts = prepare_for_gemini(file, filename, kind, file_type)
            result = read_document(parts, filename, file_type, engine, language)
    except HTTPException:
        raise
    except UnsupportedFile as e:
        raise HTTPException(status_code=415, detail=str(e))
    except json.JSONDecodeError:
        # happens when the file is so long that the answer gets cut off
        raise HTTPException(status_code=422, detail="This file is too long to read in one go. Please upload a shorter part of it.")
    except Exception as e:
        logger.exception("Extraction failed: %s", e)
        raise ai_error_response(e, "Could not read this file. Please try again.")

    result["file_kind"] = kind
    return result


@app.post("/chat/stream")
@limiter.limit("20/minute")
def chat_stream(request: Request, body: ChatRequest, user_id: int = Depends(get_current_user_id)):
    question = body.query.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Query cannot be empty.")

    def event_stream():
        # server-sent events: one "data: ..." line for every piece of the answer
        try:
            for chunk in answer_question(user_id, question, body.known_allergies, body.current_medicines):
                yield f"data: {json.dumps({'chunk': chunk})}\n\n"
        except Exception as e:
            logger.error("Chat failed: %s", e)
            message = friendly_error(e, "The assistant is not available right now, please try again in a minute.")
            yield f"data: {json.dumps({'chunk': message})}\n\n"
        yield "data: [DONE]\n\n"

    # X-Accel-Buffering: without this the proxy waits for the whole answer before it sends anything
    return StreamingResponse(event_stream(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@app.post("/chat/clear")
def clear_chat(user_id: int = Depends(get_current_user_id)):
    if not clear_history(user_id):
        raise HTTPException(status_code=503, detail="Could not clear the chat right now, please try again.")
    return {"message": "cleared"}


# ---------- only called by django ----------
# embed and delete return an error when they fail, so django knows it has to try again

@app.post("/embed_record", dependencies=[Depends(require_internal_key)])
def embed_record(body: EmbedRecordRequest):
    if not embed_medical_record(body.model_dump()):
        raise HTTPException(status_code=500, detail="Failed to save into vector database.")
    return {"message": "ok"}


@app.post("/delete_record", dependencies=[Depends(require_internal_key)])
def delete_record(body: DeleteRecordRequest):
    if not delete_medical_record(body.record_id):
        raise HTTPException(status_code=500, detail="Failed to delete from vector database.")
    return {"message": "ok"}


@app.post("/explain_interaction", dependencies=[Depends(require_internal_key)])
def explain_interaction(body: ExplainInteractionRequest):
    # django found this clash in the DDInter database. gemini doesn't decide anything here,
    # it only explains it in simple words
    prompt = f"""The drug interaction database DDInter lists {body.drug_a} and {body.drug_b} as an interaction (level: {body.level or 'unknown'}).
Explain to a patient in one or two short and simple sentences what can happen when both are taken together.
Do not tell them to stop, skip or change a medicine. Write plain text, no headings and no lists."""
    try:
        return {"explanation": ask_gemini(prompt, timeout=15, time_limit=10).text.strip()}
    except Exception as e:
        logger.error("Explaining an interaction failed: %s", e)
        raise ai_error_response(e, "Could not explain this right now. Please try again.")
