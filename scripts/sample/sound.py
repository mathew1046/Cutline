"""Original sound design: waves, foghorn, radio squelch and hull resonance."""

import math
import subprocess

import numpy as np
from scipy import signal
from scipy.io import wavfile


RATE = 48000
DURATION = 58
LINE = "Tuesday, November eighteenth. Crossing forecast: dense fog through dawn."
VOICE_START = 42.14
VOICE_END = 47.94


def smooth(x):
    p = np.clip(x, 0, 1)
    return p*p*(3-2*p)


def gate(t, start, end, attack=0.25, release=0.32):
    return smooth((t-start)/attack) * smooth((end-t)/release)


def band(data, limits):
    return signal.sosfilt(signal.butter(2, limits, 'bandpass', fs=RATE, output='sos').astype(np.float32), data)


def rms(data):
    return float(np.sqrt(np.mean(data*data)))


def voice(wav):
    data = subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-i', str(wav), '-ar', str(RATE), '-ac', '1',
                           '-f', 'f32le', '-'], check=True, stdout=subprocess.PIPE).stdout
    words = np.frombuffer(data, dtype=np.float32).copy()
    sound = np.flatnonzero(np.abs(words) > 0.012 * np.max(np.abs(words)))
    if not sound.size:
        raise ValueError('The radio source contains no speech samples.')
    words = words[max(sound[0]-2300, 0):min(sound[-1]+2900, words.size)]
    length = (VOICE_END-VOICE_START) * RATE
    if words.size > length:
        adjust = words.size / length
        words = np.frombuffer(subprocess.run(
            ['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-',
             '-af', f'atempo={adjust:.7f}', '-f', 'f32le', '-'], input=words.tobytes(), check=True,
            stdout=subprocess.PIPE).stdout, dtype=np.float32).copy()
    words = band(words, (255, 3580))
    words = np.tanh(words * 1.75 / max(0.1, float(np.max(np.abs(words)))))
    words *= 0.12 / max(0.03, rms(words))
    # Keep the consonants clean; color the edges with a short radio speaker echo.
    early = int(RATE*0.031)
    words[early:] += words[:-early]*0.10
    return words, len(words) / RATE


def soundtrack(wav, output):
    rng = np.random.default_rng(51425)
    t = np.arange(RATE*DURATION, dtype=np.float32)/RATE
    left = np.zeros_like(t)
    right = np.zeros_like(t)

    def add(sound, left_gain=1., right_gain=1., lag=0):
        delay = round(lag*RATE)
        left[:sound.size] += sound*left_gain
        right[delay:delay+sound.size] += sound[:t.size-delay]*right_gain

    def hiss(limits):
        n = band(rng.normal(0, 1, t.size).astype(np.float32), limits)
        return n / rms(n)

    air = hiss((77, 859))
    spray = hiss((621, 4160))
    internal = gate(t,19,49.5,0.16,0.25)
    exterior = 1 - internal*(0.88-0.28*gate(t,28.5,35,0.18,0.14))
    exterior *= 1-smooth((t-49.46)/0.23)
    breathing = 0.54+0.25*np.sin(0.66*t+0.5)+0.17*np.sin(1.59*t-0.1)
    add(exterior*(air*0.015+spray*0.009)*breathing, 0.92, 0.75, 0.010)
    add(exterior*hiss((196, 2840))*(0.004+breathing*0.011), 0.56, 0.95)

    for at, pitch, loud in [(4.58,118,0.245),(12.52,118,0.101)]:
        u = t - at
        body = gate(t,at,at+2.76,0.27,0.63)
        phase = (math.tau*pitch)*u + 0.52*np.sin(1.6*u) + 0.13*np.sin(18*u)
        horn = body*(0.65*np.sin(phase)+0.24*np.sin(2*phase+0.3)+0.107*np.sin(3*phase+1)+0.064*np.sin(5*phase+0.9))
        horn += 0.04*body*air
        add(horn*loud,0.84,0.96,0.004)
        reflection = round(0.39*RATE)
        add(np.pad(horn[:-reflection],(reflection,0))*loud*0.17,0.91,0.67,0.047)

    # Hull and engine tones, with an audible shift inside the pilothouse.
    deck = gate(t,0,42,1.8,4.9)
    motor = np.sin(math.tau*49.8*t+0.45*np.sin(3.2*t)) + 0.18*np.sin(math.tau*99.7*t+0.59)
    add(deck*(0.013+internal*0.017)*motor, 0.9, 0.82, 0.004)
    for at, freq, volume in [(1.8,161,0.033),(9.7,144,0.024),(18.85,98,0.044),(29.2,264,0.035),(35.04,94,0.023),(49.51,63,0.069),(52.26,76,0.096),(53.27,112,0.045)]:
        u = np.maximum(0,t-at)
        decay = smooth(u/0.014)*np.exp(-u/(0.50 if at>49 else 0.26))
        clank = np.sin(math.tau*freq*u)+0.22*np.sin(math.tau*freq*2.63*u)+0.09*np.sin(math.tau*freq*4.24*u)
        add(decay*(clank+0.15*air)*volume, 0.78, 0.96, 0.011)

    # A soft detuned bed maintains tension without masking the horn or speech.
    pad = gate(t,6.1,41.7,5.6,3.1)*0.017
    for i,freq in enumerate((57.75,86.45,129.72,173.03)):
        pad_source = np.sin(math.tau*freq*t+np.sin(t*0.38+i)*0.67+i)*pad*(1/(1.22+i))
        add(pad_source,0.89,0.83,0.002+i*0.001)

    transmission = gate(t,41.86,48.56,0.035,0.26)
    static = hiss((600,4490))
    roughness = (0.7+0.3*np.sin(81.37*t+0.4))
    power_on = gate(t,39.63,39.79,0.014,0.12)
    tune = np.sin(math.tau*(833*t-45*np.maximum(0,t-41.72)**2))
    add(tune*(gate(t,41.76,42.08,0.08,0.11)*0.009+power_on*0.042),0.72,0.91)
    spark = (0.069*gate(t,41.84,42.19,0.036,0.14) + 0.036*gate(t,48.11,48.55,0.047,0.16))
    crackle = spark + transmission*(0.006+0.008*roughness)+power_on*0.022
    add(static*crackle,0.94,0.88,0.003)
    words, duration = voice(wav)
    start = round(VOICE_START*RATE)
    left[start:start+len(words)] += words*0.93
    right[start:start+len(words)] += words

    hollow = gate(t,49.54,58,1.1,1.06)
    pressure = hiss((32,260))
    hollow_tone = np.sin(math.tau*47.0*t+2.1*np.sin((t-49.5)*1.59)) + 0.46*np.sin(math.tau*93.2*t)
    add(hollow*(hollow_tone*0.034+pressure*(0.013+0.016*gate(t,51.6,57.14,1.3,2.4))), 0.92, 0.88, 0.018)
    bed = np.column_stack((left,right))
    bed *= (gate(t,0,DURATION,0.65,0.72)*1.42)[:,None]
    safe = np.tanh(bed*1.14)*0.90
    wavfile.write(output, RATE, np.rint(safe*32767).astype(np.int16))
    print(f'Radio starts at {VOICE_START:.2f}s; spoken line ends at {VOICE_START+duration:.2f}s.', flush=True)
