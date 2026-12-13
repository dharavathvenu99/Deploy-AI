"""
DeployAI Hackathon Demo Video Generator — MoviePy v2 Compatible
Generates a narrated ~56-second MP4 video with animated slides using Pillow + MoviePy 2.x
"""

import asyncio, os, sys, math, tempfile
import edge_tts
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from moviepy import AudioFileClip, CompositeAudioClip, VideoClip, concatenate_videoclips

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")

# ── CONFIG ────────────────────────────────────────────────────────────────
W, H = 1920, 1080
FPS  = 24
OUT  = os.path.join(os.path.dirname(os.path.abspath(__file__)), "DeployAI_Demo_Video.mp4")
VOICE = "en-IN-NeerjaNeural"

# DeployAI colour palette
BG     = (7,   8,  20)
PURPLE = (139, 92, 246)
CYAN   = (6,  182, 212)
GREEN  = (16, 185, 129)
YELLOW = (245,158,  11)
RED    = (239,  68,  68)
WHITE  = (241, 245, 249)
MUTED  = (100, 116, 139)

# ── FONT LOADER ────────────────────────────────────────────────────────────
def fnt(size):
    for path in [
        "C:/Windows/Fonts/seguibl.ttf",
        "C:/Windows/Fonts/segoeuib.ttf",
        "C:/Windows/Fonts/calibrib.ttf",
        "C:/Windows/Fonts/arial.ttf",
    ]:
        try:
            return ImageFont.truetype(path, size)
        except OSError:
            continue
    return ImageFont.load_default()

F120 = fnt(120)
F72  = fnt(72)
F48  = fnt(48)
F36  = fnt(36)
F28  = fnt(28)
F22  = fnt(22)
F18  = fnt(18)

# ── DRAW HELPERS ──────────────────────────────────────────────────────────
def base_frame():
    img = Image.new("RGB", (W, H), BG)
    d   = ImageDraw.Draw(img)
    for x in range(0, W, 60):
        d.line([(x,0),(x,H)], fill=(18,19,38), width=1)
    for y in range(0, H, 60):
        d.line([(0,y),(W,y)], fill=(18,19,38), width=1)
    return img, d

def soft_glow(img, cx, cy, r, color, steps=6, alpha=0.12):
    for i in range(steps, 0, -1):
        ri    = int(r * i / steps)
        layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        ld    = ImageDraw.Draw(layer)
        a     = int(alpha * 255 * i / steps)
        ld.ellipse([cx-ri, cy-ri, cx+ri, cy+ri], fill=(*color, a))
        img   = Image.alpha_composite(img.convert("RGBA"), layer).convert("RGB")
    return img

def rr(d, x1, y1, x2, y2, r, fill=None, outline=None, width=1):
    d.rounded_rectangle([x1,y1,x2,y2], radius=r, fill=fill, outline=outline, width=width)

def cx_text(d, y, text, f, color=WHITE):
    bb = d.textbbox((0,0), text, font=f)
    d.text(((W-(bb[2]-bb[0]))//2, y), text, font=f, fill=color)

def pill(d, cx, cy, text, col, f=None):
    f  = f or F28
    bb = d.textbbox((0,0), text, font=f)
    tw, th = bb[2]-bb[0], bb[3]-bb[1]
    px, py = 18, 10
    x1,y1 = cx-tw//2-px, cy-th//2-py
    x2,y2 = cx+tw//2+px, cy+th//2+py
    rr(d, x1,y1,x2,y2, 24, fill=tuple(c//5 for c in col), outline=col, width=2)
    d.text((x1+px, y1+py), text, font=f, fill=col)

def lerp_col(c1, c2, t):
    return tuple(int(c1[i] + (c2[i]-c1[i])*t) for i in range(3))

def ease(t): return t*t*(3-2*t)  # smoothstep

# ── SLIDE RENDERERS ───────────────────────────────────────────────────────

def slide_intro(t, dur):
    img, d = base_frame()
    img = soft_glow(img, 350, 250, 700, PURPLE, alpha=0.10)
    img = soft_glow(img, W-200, H-150, 500, CYAN, alpha=0.07)
    d   = ImageDraw.Draw(img)

    f   = min(1.0, ease(t/0.8))

    # Floating rocket box
    ry  = int(H//2 - 260 + 10*math.sin(t*1.8))
    rr(d, W//2-80, ry-80, W//2+80, ry+80, 28,
       fill=(25,15,55), outline=lerp_col((0,0,0), PURPLE, f), width=3)
    d.text((W//2-38, ry-54), "🚀", font=fnt(80))

    # DeployAI gradient text
    title  = "DeployAI"
    bb     = d.textbbox((0,0), title, font=F120)
    tw     = bb[2]-bb[0]
    base_x = (W-tw)//2
    ty     = ry+110
    for i, ch in enumerate(title):
        bx  = d.textbbox((0,0), title[:i], font=F120)[2]
        r2  = lerp_col(WHITE, PURPLE, i/max(1,len(title)-1))
        col = tuple(int(c*f) for c in r2)
        d.text((base_x+bx, ty), ch, font=F120, fill=col)

    # Subtitle
    sc  = tuple(int(c*f) for c in MUTED)
    cx_text(d, ty+138, "AI-Powered Application Deployment Platform", F36, sc)

    # Badges (staggered)
    if t > 1.2:
        bf = ease(min(1.0, (t-1.2)/0.5))
        by = ty+218
        for i,(cx2,txt,col) in enumerate([
            (W//2-380, "✦ v2.0 Enterprise Ready", PURPLE),
            (W//2,     "⚡ Gemini AI Powered",     CYAN),
            (W//2+380, "✓ Multi-Cloud Deploy",     GREEN),
        ]):
            col2 = tuple(int(c*bf) for c in col)
            pill(d, cx2, by, txt, col2, F22)

    if t > 2.2:
        tf = ease(min(1.0,(t-2.2)/0.5))
        tc = tuple(int(c*tf) for c in MUTED)
        cx_text(d, ty+298, "From code to live URL — in minutes.", F28, tc)

    return np.array(img)


def slide_problem(t, dur):
    img, d = base_frame()
    img = soft_glow(img, W//2, 200, 600, RED, alpha=0.07)
    d   = ImageDraw.Draw(img)

    cx_text(d, 60, "The Problem", F72, WHITE)
    cx_text(d, 165, "Developers lose hours to repetitive, error-prone processes", F28, MUTED)

    items = [
        ("⚙️",  "Config Errors",     "Wrong settings,\nmissing files,\nbroken env vars"),
        ("💥",  "Build Failures",    "Cryptic errors\nwith no clear\nfix or guidance"),
        ("📦",  "Dependency Issues", "Missing packages,\nversion conflicts,\nbroken manifests"),
        ("⏳",  "Manual Steps",      "Hours of setup,\nconfiguration,\nand debugging"),
    ]
    cw, ch = 390, 380
    sx = (W - 4*cw - 3*36) // 2
    for i,(icon,title,desc2) in enumerate(items):
        delay = i*0.35
        if t < delay: continue
        f2 = ease(min(1.0,(t-delay)/0.45))
        tx = int(sx + i*(cw+36) + (1-f2)*50)
        ty = 240
        bg = tuple(int(c*f2) for c in (30,10,10))
        bd = tuple(int(c*f2) for c in (100,25,25))
        rr(d, tx, ty, tx+cw, ty+ch, 22, fill=bg, outline=bd, width=2)
        d.text((tx+cw//2-30, ty+24), icon, font=fnt(64))
        d.text((tx+28, ty+110), title, font=F36, fill=tuple(int(c*f2) for c in (252,165,165)))
        for j,ln in enumerate(desc2.split("\n")):
            d.text((tx+28, ty+160+j*36), ln, font=F22, fill=tuple(int(c*f2) for c in MUTED))
    return np.array(img)


def slide_solution(t, dur):
    img, d = base_frame()
    img = soft_glow(img, 350, H//2, 600, PURPLE, alpha=0.09)
    img = soft_glow(img, W-150, H-100, 450, GREEN, alpha=0.06)
    d   = ImageDraw.Draw(img)

    lx = 80
    pill(d, 220, 82, "✦ The Solution", PURPLE, F22)
    d.text((lx, 120), "Meet DeployAI", font=F72, fill=WHITE)
    for j,ln in enumerate(["Autonomous AI that analyzes your project,",
                             "detects issues, generates fixes, and deploys."]):
        d.text((lx, 230+j*46), ln, font=F28, fill=MUTED)

    steps = [
        (PURPLE,"1","🔍 AI Project Analysis",
         "Gemini AI detects framework, language, port, build commands\nand environment variables automatically"),
        (CYAN,  "2","🏆 Multi-Provider Ranking",
         "Compares Netlify, Vercel & Render with compatibility scores\nand transparent ₹ pricing for Indian developers"),
        (GREEN, "3","🚀 Live Deployment Pipeline",
         "5-stage pipeline streams real-time logs and delivers\na health-checked live URL in minutes"),
    ]
    for i,(col,num,title,desc2) in enumerate(steps):
        delay = 0.4+i*0.4
        if t < delay: continue
        f2 = ease(min(1.0,(t-delay)/0.4))
        sy = 380 + i*200
        rr(d, lx, sy, 880, sy+175, 18,
           fill=tuple(int(c*f2//5) for c in col),
           outline=tuple(int(c*f2//2) for c in col), width=2)
        d.ellipse([lx+14,sy+14,lx+72,sy+72], fill=tuple(int(c*f2//3) for c in PURPLE))
        d.text((lx+26,sy+18), num, font=F36, fill=tuple(int(c*f2) for c in col))
        d.text((lx+88,sy+18), title, font=F28, fill=tuple(int(c*f2) for c in WHITE))
        for j,ln in enumerate(desc2.split("\n")):
            d.text((lx+88,sy+65+j*34), ln, font=F22, fill=tuple(int(c*f2) for c in MUTED))

    # Terminal right side
    if t > 1.2:
        tf = ease(min(1.0,(t-1.2)/0.5))
        tx,ty2,tw2,th2 = 940, 110, 900, 840
        rr(d, tx,ty2,tx+tw2,ty2+th2, 18, fill=(6,7,18),
           outline=tuple(int(c*tf//2) for c in GREEN), width=2)
        for di,dc in enumerate([(239,68,68),(245,158,11),(16,185,129)]):
            d.ellipse([tx+18+di*22,ty2+14,tx+30+di*22,ty2+26], fill=dc)
        d.text((tx+82,ty2+10), "DeployAI Terminal", font=F18, fill=MUTED)

        lines = [
            (PURPLE, "✦ Gemini AI Analysis Starting..."),
            (GREEN,  "✓ Framework: FastAPI (Python 3)"),
            (GREEN,  "✓ Language: Python 3.13"),
            (GREEN,  "✓ Port: 8000"),
            (GREEN,  "✓ Build: pip install -r requirements.txt"),
            (GREEN,  "✓ Start: uvicorn main:app --port $PORT"),
            (YELLOW, "⚡ Confidence Score: 96%"),
            (MUTED,  ""),
            (PURPLE, "✦ Provider: Render (98% Match, ₹0/mo)"),
            (GREEN,  "✓ Initializing build environment..."),
            (GREEN,  "✓ Installing dependencies..."),
            (GREEN,  "✓ Provisioning cloud resources..."),
            (GREEN,  "✓ Uploading build artifacts..."),
            (GREEN,  "✓ Health check passed: 200 OK (34ms)"),
            (MUTED,  ""),
            (GREEN,  "🎉 DEPLOYED → https://eduai-app.deployai.live"),
        ]
        visible = int(min(len(lines),(t-1.2)*5))
        for li,(lc,lt) in enumerate(lines[:visible]):
            col2 = tuple(int(c*tf) for c in lc)
            d.text((tx+18, ty2+48+li*46), lt, font=F22, fill=col2)

    return np.array(img)


def slide_tech(t, dur):
    img, d = base_frame()
    img = soft_glow(img, W//2, H//2, 700, PURPLE, alpha=0.07)
    img = soft_glow(img, W-100,100, 400, CYAN, alpha=0.05)
    d   = ImageDraw.Draw(img)

    cx_text(d, 55, "Built With Modern Tech", F72, WHITE)

    techs = [
        ("⚛️","React 19","Frontend UI",PURPLE),
        ("⚡","Vite 8","Build Tool",PURPLE),
        ("🎨","Tailwind v4","Styling",PURPLE),
        ("🐍","Python 3.13","Backend",CYAN),
        ("🚀","FastAPI","REST API",CYAN),
        ("🗄️","SQLAlchemy","ORM / DB",GREEN),
        ("🤖","Gemini AI","AI Analysis",GREEN),
        ("🐙","GitHub","Repo Connect",PURPLE),
        ("🌐","Netlify","Live Deploy",CYAN),
        ("☁️","Render/Vercel","Cloud Providers",GREEN),
    ]
    cols, cw, ch, gapx, gapy = 5, 330, 220, 22, 20
    gx = (W - cols*cw-(cols-1)*gapx)//2
    gy = 200

    for i,(icon,name,desc2,col) in enumerate(techs):
        c2,r2 = i%cols, i//cols
        delay = r2*0.3+c2*0.12
        if t < delay: continue
        f2 = ease(min(1.0,(t-delay)/0.4))
        tx = gx+c2*(cw+gapx)
        ty2 = gy+r2*(ch+gapy)
        rr(d, tx,ty2,tx+cw,ty2+ch, 18,
           fill=tuple(int(c*f2//5) for c in col),
           outline=tuple(int(c*f2//2) for c in col), width=2)
        d.text((tx+cw//2-28, ty2+18), icon, font=fnt(52))
        bb  = d.textbbox((0,0), name, font=F28)
        d.text((tx+(cw-(bb[2]-bb[0]))//2, ty2+86), name, font=F28,
               fill=tuple(int(c*f2) for c in WHITE))
        bb2 = d.textbbox((0,0), desc2, font=F22)
        d.text((tx+(cw-(bb2[2]-bb2[0]))//2, ty2+128), desc2, font=F22,
               fill=tuple(int(c*f2) for c in MUTED))

    return np.array(img)


def slide_benefits(t, dur):
    img, d = base_frame()
    img = soft_glow(img, 200, H//2, 500, PURPLE, alpha=0.09)
    img = soft_glow(img, W-100,100, 400, GREEN, alpha=0.05)
    d   = ImageDraw.Draw(img)

    pill(d, 220, 72, "✦ Why DeployAI", PURPLE, F22)
    d.text((80,110), "Key Benefits", font=F72, fill=WHITE)
    for j,ln in enumerate(["One platform to analyze,","fix, and deploy any web project."]):
        d.text((80,245+j*44), ln, font=F28, fill=MUTED)

    benefits = [
        (PURPLE,"🤖","AI-Powered Error Analysis",
         "Gemini AI diagnoses failures, explains root cause,\nand generates a 1-click automated fix command"),
        (CYAN,  "⚡","Automated Deployment Pipeline",
         "5-stage pipeline — sanitize → install → build → provision\n→ health check — with live streaming logs"),
        (GREEN, "🏆","Multi-Cloud Cost Comparison (INR)",
         "Ranks Netlify, Vercel & Render with compatibility scores\nand transparent ₹ pricing for Indian developers"),
        (YELLOW,"📱","Mobile Preview & QR Code Testing",
         "In-app phone mockup preview and instant QR code\n— test on any device immediately"),
        (RED,   "🔒","Secure Sandbox Architecture",
         "Zip-Slip defense, zero untrusted execution, mandatory\ncost approval before any cloud provisioning"),
    ]
    rx = 760
    for i,(col,icon,title,desc2) in enumerate(benefits):
        delay = i*0.32
        if t < delay: continue
        f2 = ease(min(1.0,(t-delay)/0.35))
        by = 50 + i*190
        rr(d, rx,by,W-80,by+175, 18,
           fill=tuple(int(c*f2//6) for c in col),
           outline=tuple(int(c*f2//3) for c in col), width=2)
        rr(d, rx+14,by+14,rx+82,by+82, 14,
           fill=tuple(int(c*f2//4) for c in col))
        d.text((rx+20, by+18), icon, font=fnt(50))
        d.text((rx+100,by+20), title, font=F28, fill=tuple(int(c*f2) for c in WHITE))
        for j,ln in enumerate(desc2.split("\n")):
            d.text((rx+100,by+68+j*34), ln, font=F22, fill=tuple(int(c*f2) for c in MUTED))

    return np.array(img)


def slide_closing(t, dur):
    img, d = base_frame()
    pulse = 0.5+0.5*math.sin(t*2.2)
    img = soft_glow(img, W//2, H//2, int(450+pulse*100), PURPLE, alpha=0.14)
    img = soft_glow(img, W//2, H//2, int(300+pulse*60),  CYAN,   alpha=0.07)
    d   = ImageDraw.Draw(img)

    f  = ease(min(1.0,t/0.8))
    # Spinning ring
    cx2, cy2 = W//2, H//2-220
    r2 = 90
    for deg in range(0,360,5):
        rad   = math.radians(deg)
        ratio = ((deg/360)+t*0.12)%1.0
        col2  = lerp_col(PURPLE, CYAN, ratio)
        ox    = cx2+int((r2+8)*math.cos(rad))
        oy    = cy2+int((r2+8)*math.sin(rad))
        d.ellipse([ox-5,oy-5,ox+5,oy+5], fill=(*col2, int(f*220)))
    rr(d, cx2-r2,cy2-r2,cx2+r2,cy2+r2, 30, fill=(10,8,22))
    d.text((cx2-42, cy2-54), "🚀", font=fnt(80))

    # Title
    title = "DeployAI"
    bb    = d.textbbox((0,0), title, font=F120)
    tw    = bb[2]-bb[0]
    bx2   = (W-tw)//2
    ty    = cy2+120
    for i,ch in enumerate(title):
        off  = d.textbbox((0,0), title[:i], font=F120)[2]
        col2 = lerp_col(WHITE, PURPLE, i/max(1,len(title)-1))
        d.text((bx2+off, ty), ch, font=F120, fill=tuple(int(c*f) for c in col2))

    if t > 1.0:
        tf = ease(min(1.0,(t-1.0)/0.5))
        words = [("Build.  ",PURPLE),("Fix.  ",CYAN),("Deploy.  ",GREEN),("Simplified.",WHITE)]
        full  = "".join(w for w,_ in words)
        bb2   = d.textbbox((0,0), full, font=F48)
        xoff  = (W-(bb2[2]-bb2[0]))//2
        yy    = ty+145
        for word,wc in words:
            wc2 = tuple(int(c*tf) for c in wc)
            d.text((xoff,yy), word, font=F48, fill=wc2)
            xoff += d.textbbox((0,0),word,font=F48)[2]

    if t > 2.0:
        pf = ease(min(1.0,(t-2.0)/0.5))
        py = ty+225
        for cx3,txt,col in [
            (W//2-380,"✦ AI-Powered",   PURPLE),
            (W//2,    "⚡ Multi-Cloud",  CYAN),
            (W//2+380,"✓ Prod-Ready",   GREEN),
        ]:
            pill(d, cx3, py, txt, tuple(int(c*pf) for c in col), F22)

    return np.array(img)


# ── BUILD & EXPORT ─────────────────────────────────────────────────────────
def build_clip(fn, duration):
    def make_frame(t):
        return fn(min(t, duration-0.02), duration)
    clip = VideoClip(make_frame, duration=duration)
    return clip


if __name__ == "__main__":
    print("=" * 55)
    print("  [VIDEO] DeployAI Hackathon Demo Video Generator")
    print("=" * 55)
    print(f"  Resolution : {W}x{H}")
    print(f"  FPS        : {FPS}")
    print(f"  Output     : {OUT}")
    print()

    segments = [
        ("1/6  Intro (title card)", slide_intro, 15,
         "Meet DeployAI, the AI-powered application deployment platform. Go from code to a live URL in minutes."),
        ("2/6  Problem (pain points)", slide_problem, 8,
         "Build failures, dependency conflicts, and manual setup waste developers' time."),
        ("3/6  Solution (overview)", slide_solution, 9,
         "DeployAI analyzes projects, recommends cloud providers, and deploys with health checks."),
        ("4/6  Tech Stack (grid)", slide_tech, 8,
         "React, FastAPI, and Gemini AI power this multi-cloud deployment platform."),
        ("5/6  Key Benefits", slide_benefits, 8,
         "AI diagnosis, automated deployment, cost comparisons, mobile previews, and secure execution."),
        ("6/6  Closing (tagline)", slide_closing, 8,
         "DeployAI helps you build, fix, and deploy with confidence."),
    ]

    clips = []
    for label, fn, dur, _ in segments:
        print(f"  [rendering] {label} ({dur}s)...")
        clip = build_clip(fn, dur)
        clips.append(clip)

    with tempfile.TemporaryDirectory(prefix="deployai-narration-") as audio_dir:
        narration_files = []
        audio_sources = []
        final = None
        try:
            async def create_narration_files():
                for index, (label, _, _, text) in enumerate(segments):
                    audio_path = os.path.join(audio_dir, f"narration-{index + 1}.mp3")
                    print(f"  [voice] Generating narration for {label}...")
                    await edge_tts.Communicate(
                        text,
                        voice=VOICE,
                        rate="+30%",
                    ).save(audio_path)
                    narration_files.append(audio_path)

            asyncio.run(create_narration_files())

            print()
            print("  [link] Combining slides and narration...")
            final = concatenate_videoclips(clips, method="compose")
            audio_tracks = []
            start_time = 0
            for (label, _, duration, _), audio_path in zip(segments, narration_files):
                audio = AudioFileClip(audio_path)
                audio_sources.append(audio)
                if audio.duration > duration:
                    raise ValueError(
                        f"Narration for {label} is longer than its {duration}-second slide. "
                        "Shorten the narration text or increase the slide duration."
                    )
                audio_tracks.append(audio.with_start(start_time))
                start_time += duration

            final = final.with_audio(
                CompositeAudioClip(audio_tracks).with_duration(final.duration)
            )
            print("  [save] Encoding narrated MP4 — please wait...")
            final.write_videofile(
                OUT,
                fps=FPS,
                codec="libx264",
                audio_codec="aac",
                ffmpeg_params=["-crf","20","-preset","fast","-pix_fmt","yuv420p"],
            )

            size_mb = os.path.getsize(OUT) / 1024 / 1024
            print()
            print(f"  [done] File size: {size_mb:.1f} MB")
            print(f"  [file] Saved: {OUT}")
        finally:
            if final is not None:
                final.close()
            for audio in audio_sources:
                audio.close()
            for clip in clips:
                clip.close()
