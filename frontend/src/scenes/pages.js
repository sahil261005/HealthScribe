// draws the pages for the "add a record" scene: a few samples, and the file someone just chose
import { inkPaths, write } from '../handwriting';
import { MEDICINES, NOTES } from '../samplePrescription';
import { formatFileSize } from '../utils';

const INK = '#0F1E2B';
const SOFT = '#52636F';
const LINE = '#D3DCE3';
const MAX_SIZE = 1500; // pixels, more than that you can't see anyway

const makeCanvas = (width, height, background = '#FFFFFF') => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width);
    canvas.height = Math.round(height);
    const g = canvas.getContext('2d', { willReadFrequently: true });
    g.fillStyle = background;
    g.fillRect(0, 0, canvas.width, canvas.height);
    return [canvas, g];
};
const text = (g, value, x, y, font, color = INK) => {
    g.font = `${font} , sans-serif`;
    g.fillStyle = color;
    g.fillText(value, x, y);
};
const rule = (g, x, y, width, color = LINE, height = 2) => {
    g.fillStyle = color;
    g.fillRect(x, y, width, height);
};

const drawPrescription = () => {
    const [canvas, g] = makeCanvas(700, 940);
    text(g, 'Dr. Meera Iyer', 54, 92, '600 36px "Familjen Grotesk"');
    text(g, 'MD (General Medicine)', 54, 122, '400 19px "IBM Plex Sans"', SOFT);
    rule(g, 54, 148, 592, INK, 3);
    g.fillStyle = '#1B3F8B';
    [...NOTES, ...MEDICINES].forEach((line, i) => {
        write(line.hand, 62, 0, 19, line.seed).forEach(stroke => inkPaths(stroke, 2.3).forEach(d => {
            g.save();
            g.translate(0, 250 + i * 118 + (i > 2 ? 40 : 0));
            g.fill(new Path2D(d));
            g.restore();
        }));
    });
    return canvas;
};

const drawLabReport = () => {
    const [canvas, g] = makeCanvas(700, 900);
    text(g, 'Blood report', 54, 96, '600 40px "Familjen Grotesk"');
    rule(g, 54, 130, 592, INK, 3);
    [['HbA1c', '6.3 %', '4.0 - 5.6'], ['Glucose', '118 mg/dL', '70 - 100'], ['Cholesterol', '212 mg/dL', '< 200'], ['Hemoglobin', '13.9 g/dL', '13 - 17'], ['Creatinine', '1.0 mg/dL', '0.7 - 1.3'], ['TSH', '2.1 uIU/mL', '0.4 - 4.0']].forEach((row, i) => {
        const y = 200 + i * 108;
        text(g, row[0], 54, y, '500 29px "IBM Plex Sans"');
        text(g, row[1], 290, y, '600 29px "IBM Plex Sans"', i < 3 ? '#B92D17' : INK);
        text(g, row[2], 500, y, '400 26px "IBM Plex Sans"', SOFT);
        rule(g, 54, y + 36, 592);
    });
    return canvas;
};

// a chest x-ray, only light shapes on a dark film
const drawXray = () => {
    const [canvas, g] = makeCanvas(700, 820, '#0B1620');
    g.filter = 'blur(26px)';
    g.fillStyle = 'rgba(176, 205, 226, 0.5)';
    g.beginPath();
    g.ellipse(350, 440, 270, 340, 0, 0, 7);
    g.fill();
    g.fillStyle = 'rgba(9, 18, 27, 0.92)';
    [[232, -0.1], [468, 0.1]].forEach(([x, turn]) => {
        g.beginPath();
        g.ellipse(x, 420, 92, 218, turn, 0, 7);
        g.fill();
    });
    g.fillStyle = 'rgba(203, 224, 240, 0.75)';
    g.beginPath();
    g.ellipse(392, 520, 92, 112, 0.5, 0, 7);
    g.fill();
    g.fillRect(328, 60, 44, 700);
    g.filter = 'blur(3px)';
    g.lineWidth = 15;
    for (let i = 0; i < 8; i++) {
        g.strokeStyle = `rgba(205, 226, 242, ${0.42 - i * 0.02})`;
        [-1, 1].forEach(side => {
            g.beginPath();
            g.moveTo(350, 190 + i * 58);
            g.bezierCurveTo(350 + side * 110, 130 + i * 60, 350 + side * 240, 190 + i * 62, 350 + side * (222 + i * 4), 300 + i * 60);
            g.stroke();
        });
    }
    g.filter = 'none';
    text(g, 'R', 60, 88, '600 34px "IBM Plex Sans"', '#CFE0EC');
    return canvas;
};

export const drawSamples = () => [drawPrescription(), drawLabReport(), drawXray()];

// for files the browser can't show as a picture: a page with the name on it
const drawTile = (file) => {
    const [canvas, g] = makeCanvas(760, 980);
    const extension = file.name.split('.').pop().toUpperCase().slice(0, 5);
    text(g, extension, 64, 170, '600 104px "Familjen Grotesk"', '#0B62C4');
    rule(g, 64, 214, 632, INK, 3);
    // long names have no spaces, so cut them by letters
    g.font = '500 32px "IBM Plex Sans"';
    let name = file.name;
    for (let row = 0; row < 3 && name; row++) {
        let end = name.length;
        while (g.measureText(name.slice(0, end)).width > 632) end--;
        text(g, name.slice(0, end), 64, 280 + row * 44, '500 32px "IBM Plex Sans"');
        name = name.slice(end);
    }
    text(g, formatFileSize(file.size), 64, 430, '400 27px "IBM Plex Sans"', SOFT);
    for (let i = 0; i < 9; i++) rule(g, 64, 510 + i * 46, i % 4 === 3 ? 380 : 632 - (i % 3) * 50, '#E1E8ED', 12);
    return canvas;
};

const drawText = async (file) => {
    const [canvas, g] = makeCanvas(860, 1120);
    const lines = (await file.slice(0, 5000).text()).split('\n');
    let y = 84;
    g.font = '400 23px "IBM Plex Sans", sans-serif';
    g.fillStyle = INK;
    for (const line of lines) {
        let row = '';
        for (const word of line.replace(/\t|,/g, '$&  ').split(' ')) {
            if (row && g.measureText(`${row} ${word}`).width > 740) {
                g.fillText(row, 60, y);
                y += 33;
                row = '';
            }
            row = row ? `${row} ${word}` : word;
        }
        g.fillText(row, 60, y);
        y += 33;
        if (y > 1080) break;
    }
    return canvas;
};

const drawPicture = (source, width, height) => {
    const scale = Math.min(1, MAX_SIZE / Math.max(width, height));
    const [canvas, g] = makeCanvas(width * scale, height * scale);
    g.drawImage(source, 0, 0, canvas.width, canvas.height);
    return canvas;
};

// one picture from the beginning of the video
const drawVideo = (file) => new Promise((resolve, reject) => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(file);
    const finish = (action) => {
        clearTimeout(timer);
        action();
        URL.revokeObjectURL(url);
    };
    const timer = setTimeout(() => finish(() => reject(new Error('video takes too long'))), 5000);
    video.muted = true;
    video.playsInline = true;
    video.onloadeddata = () => { video.currentTime = Math.min(1, video.duration / 2 || 0); };
    video.onseeked = () => finish(() => resolve(drawPicture(video, video.videoWidth, video.videoHeight)));
    video.onerror = () => finish(() => reject(new Error('the browser cannot play it')));
    video.src = url;
});

export const drawFile = async (file, kind) => {
    try {
        if (kind === 'image') {
            const picture = await createImageBitmap(file);
            const canvas = drawPicture(picture, picture.width, picture.height);
            picture.close();
            return canvas;
        }
        if (kind === 'video') return await drawVideo(file);
        if (kind === 'text') return await drawText(file);
    } catch {
        // heic photos and some videos don't open in every browser, they get the page with the name
    }
    return drawTile(file);
};

const BARS = 46;

// how loud the recording is over time, as heights from 0 to 1
export const getLoudness = async (file) => {
    const quiet = Array.from({ length: BARS }, (_, i) => 0.25 + 0.55 * Math.abs(Math.sin(i * 0.61) * Math.sin(i * 0.23 + 1)));
    // a long recording needs hundreds of MB when it's decoded, then we only show the sample wave
    if (!file || file.size > 3 * 1024 * 1024) return quiet;
    const context = new AudioContext();
    try {
        const audio = await context.decodeAudioData(await file.arrayBuffer());
        const samples = audio.getChannelData(0);
        const size = Math.floor(samples.length / BARS);
        const heights = quiet.map((_, i) => {
            let loudest = 0;
            for (let k = i * size; k < (i + 1) * size; k += 16) loudest = Math.max(loudest, Math.abs(samples[k]));
            return loudest;
        });
        const max = Math.max(...heights, 0.01);
        return heights.map(h => 0.08 + (h / max) * 0.92);
    } catch {
        return quiet;
    } finally {
        context.close();
    }
};
