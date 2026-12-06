# ClosetAI 

An AI-powered digital wardrobe and outfit recommendation web application. Upload photos of your clothes to automatically detect garment categories, patterns, and dominant colors, manage your collection securely in the cloud, and generate scored outfit combinations tailored to the occasion and weather.

**Live Demo:** [closetai-app.onrender.com](https://closetai-app.onrender.com)  
*(Note: Hosted on Render's free tier — the first AI or outfit request after 15 minutes of inactivity may take ~50 seconds while the backend wakes up.)*

---

## Features

- **User Authentication & Private Storage:** Email/password registration and login via Supabase Auth with automatic profile creation, Row Level Security (RLS), and private image buckets served through temporary signed URLs.
- **Digital Wardrobe Management:** Full CRUD workflow — upload, edit, replace images, delete (with automatic storage cleanup), search by name/color/pattern, and filter by category.
- **Dual-Mode AI Clothing Recognition:**
  - **Local GPU Mode (`VISION_MODE=local`):** Runs zero-shot classification with **FashionCLIP** (`patrickjohncyh/fashion-clip`) on PyTorch/CUDA for offline, low-latency tagging.
  - **Cloud API Mode (`VISION_MODE=api`):** Uses **Groq (`qwen/qwen3.8-27b`)** to stay well within Render's 512 MB free-tier RAM limit without sacrificing features.
  - **Dominant Color Extraction:** Center-cropped **K-Means clustering** (Pillow + NumPy + scikit-learn) mapped to a 16-color fashion palette to prevent background bleed.
- **Outfit Recommendation Engine:** Generates ranked outfit combinations (0–100% compatibility score) based on color harmony, pattern balance, occasion (`casual`, `smart_casual`, `formal`, `streetwear`), and weather (`hot`, `mild`, `cold`), complete with plain-English explanations.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React, Vite, JavaScript, CSS3 |
| **Backend** | Python, FastAPI, Uvicorn, Pydantic |
| **AI / Computer Vision** | PyTorch, Hugging Face Transformers (FashionCLIP), Groq Vision API, Pillow, NumPy, scikit-learn (K-Means) |
| **Database & Auth** | Supabase (PostgreSQL, Auth, Row Level Security, Private Storage) |
| **Deployment** | Render Static Site (Frontend) & Render Web Service (Backend) |

---

## Project Structure

```text
ClosetAI/
├── backend/
│   ├── app/
│   │   └── services/
│   │       ├── recommender.py        # Compatibility-score outfit engine
│   │       └── vision.py             # Dual-mode AI classifier + K-Means color extractor
│   ├── Dockerfile                    # Container setup for full PyTorch deployment
│   ├── main.py                       # FastAPI app, CORS, and API routes
│   ├── requirements.txt              # Full local dependencies (PyTorch / Transformers)
│   └── requirements-render.txt       # Lightweight cloud dependencies (Groq + K-Means)
└── frontend/
    ├── src/
    │   ├── components/
    │   │   ├── OutfitGenerator.jsx   # Occasion/weather controls and outfit cards
    │   │   └── Wardrobe.jsx          # Wardrobe CRUD, search, filter, AI auto-fill
    │   ├── lib/
    │   │   └── supabase.js           # Reusable Supabase client
    │   ├── App.jsx                   # Auth flow and session persistence
    │   └── App.css                   # Responsive UI styling
    ├── .env.example
    └── package.json
```

---

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Health check endpoint (`{"status": "ok"}`) |
| `POST` | `/api/analyze-clothing` | Accepts an image (`JPG`, `PNG`, `WebP`, max 5 MB) and returns suggested name, category, pattern, confidence scores, and dominant color |
| `POST` | `/api/recommend-outfits` | Accepts wardrobe items, `occasion`, `weather`, and `limit`; returns ranked outfits with scores and explanations |

---

## Local Development Setup

### Prerequisites
- Node.js (v18+)
- Python 3.11+
- A [Supabase](https://supabase.com) project with `profiles` and `clothing_items` tables and a private `wardrobe-images` storage bucket

### 1. Clone the repository
```bash
git clone [https://github.com/](https://github.com/)<your-username>/ClosetAI.git
cd ClosetAI
```

### 2. Backend setup
```bash
cd backend
python -m venv venv

# Windows (PowerShell)
.\venv\Scripts\Activate.ps1
# macOS / Linux
source venv/bin/activate

# For local GPU/CPU FashionCLIP mode:
pip install torch torchvision --index-url [https://download.pytorch.org/whl/cu124](https://download.pytorch.org/whl/cu124)
pip install -r requirements.txt

# Or for lightweight Groq API mode:
# pip install -r requirements-render.txt

uvicorn main:app --reload --port 8000
```

### 3. Frontend setup
```bash
cd frontend
npm install
cp .env.example .env.local
```

Update `frontend/.env.local` with your credentials:
```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
VITE_API_URL=http://localhost:8000
```

Start the Vite dev server:
```bash
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## Environment Variables (Production)

**Backend (Render Web Service):**
- `VISION_MODE=api`
- `GROQ_API_KEY=<your-groq-api-key>`
- `GROQ_MODEL=qwen/qwen3.8-27b`
- `ALLOWED_ORIGINS=https://closetai-app.onrender.com`
- `PYTHON_VERSION=3.11.11`

**Frontend (Render Static Site):**
- `VITE_SUPABASE_URL=<your-supabase-url>`
- `VITE_SUPABASE_PUBLISHABLE_KEY=<your-supabase-publishable-key>`
- `VITE_API_URL=https://closetai-19v8.onrender.com`
