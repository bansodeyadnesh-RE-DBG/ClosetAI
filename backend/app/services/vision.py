import base64
import colorsys
import io
import json
import os
import numpy as np
from PIL import Image
from sklearn.cluster import KMeans

MODEL_ID = "patrickjohncyh/fashion-clip"

CATEGORY_PROMPTS = {
    "tshirt": "a photo of a t-shirt",
    "shirt": "a photo of a button-down formal or casual shirt",
    "hoodie": "a photo of a hoodie sweatshirt",
    "sweater": "a photo of a knitted sweater or pullover",
    "jacket": "a photo of a jacket or coat",
    "jeans": "a photo of denim jeans",
    "trousers": "a photo of trousers or formal pants",
    "shorts": "a photo of shorts",
    "skirt": "a photo of a skirt",
    "dress": "a photo of a dress",
    "shoes": "a photo of shoes or sneakers",
    "accessories": "a photo of a fashion accessory like a bag, hat, belt, or watch",
}

PATTERN_PROMPTS = {
    "Plain": "a plain solid-colored garment with no pattern",
    "Striped": "a striped pattern garment",
    "Checked": "a checked or plaid pattern garment",
    "Floral": "a floral print garment",
    "Graphic": "a graphic print or logo garment",
    "Denim": "a textured denim fabric garment",
}

# Expanded fashion color palette (RGB)
COLOR_PALETTE = {
    "Black": (20, 20, 20),
    "Charcoal": (58, 60, 64),
    "Grey": (135, 138, 142),
    "White": (242, 242, 242),
    "Cream": (240, 232, 215),
    "Beige": (212, 195, 165),
    "Khaki": (180, 165, 125),
    "Tan": (185, 140, 95),
    "Brown": (110, 68, 40),
    "Navy": (20, 35, 85),
    "Blue": (45, 95, 175),
    "Sky Blue": (135, 190, 235),
    "Teal": (30, 125, 130),
    "Green": (40, 120, 65),
    "Olive": (100, 112, 60),
    "Mint": (150, 215, 180),
    "Red": (185, 35, 35),
    "Burgundy": (110, 25, 45),
    "Coral": (235, 115, 95),
    "Orange": (225, 115, 35),
    "Yellow": (230, 200, 55),
    "Mustard": (195, 150, 40),
    "Pink": (225, 145, 175),
    "Lavender": (175, 150, 210),
    "Purple": (110, 55, 145),
}


class ClothingAnalyzer:
    def __init__(self):
        # Defaults to "local" (FashionCLIP on RTX 3050). Set VISION_MODE=api on Render.
        self.mode = os.getenv("VISION_MODE", "local").strip().lower()
        self.device = None
        self.model = None
        self.processor = None
        self.groq_client = None

    def _load_local_model(self):
        if self.model is None:
            import torch
            from transformers import CLIPModel, CLIPProcessor

            self.device = "cuda" if torch.cuda.is_available() else "cpu"
            print(f"Loading {MODEL_ID} on {self.device}...")
            self.processor = CLIPProcessor.from_pretrained(MODEL_ID)
            self.model = CLIPModel.from_pretrained(MODEL_ID).to(self.device)
            self.model.eval()

    def _classify_zero_shot(self, image: Image.Image, prompt_map: dict[str, str]):
        import torch

        labels = list(prompt_map.keys())
        texts = list(prompt_map.values())

        inputs = self.processor(
            text=texts,
            images=image,
            return_tensors="pt",
            padding=True,
        ).to(self.device)

        with torch.no_grad():
            outputs = self.model(**inputs)
            probs = outputs.logits_per_image.softmax(dim=1)[0]

        best_idx = int(torch.argmax(probs).item())
        return labels[best_idx], round(float(probs[best_idx].item()), 3)

    def _classify_with_groq(self, image: Image.Image) -> dict:
        from groq import Groq

        if self.groq_client is None:
            self.groq_client = Groq(api_key=os.getenv("GROQ_API_KEY"))

        model_name = os.getenv("GROQ_MODEL", "qwen/qwen3.8-27b")
        valid_categories = list(CATEGORY_PROMPTS.keys()) + ["other"]

        resized = image.copy()
        resized.thumbnail((1024, 1024))
        buffer = io.BytesIO()
        resized.save(buffer, format="JPEG", quality=85)
        b64_image = base64.b64encode(buffer.getvalue()).decode("utf-8")

        prompt = (
            "You are an expert fashion stylist cataloging a garment for a digital wardrobe. "
            "Inspect the main clothing item carefully (ignore the floor/background and lighting shadows).\n"
            f"- category: choose strictly from {valid_categories}.\n"
            "- color: accurate primary color(s), e.g., 'Dusty Mauve & Sage Green', 'Black', 'Off-White'.\n"
            "- pattern: specific pattern name, e.g., 'Plain', 'Geometric Patchwork', 'Striped', 'Checked', 'Floral', 'Abstract Print', 'Graphic', 'Denim'.\n"
            "- suggested_name: concise, stylish 3-6 word item title (e.g., 'Mauve & Sage Geometric Shirt').\n"
            "- notes: 1-2 short sentences describing secondary colors, collar/neckline, sleeve length, fit, and occasion suitability.\n"
            'Return ONLY valid JSON: {"category": "...", "category_confidence": 0.95, '
            '"color": "...", "pattern": "...", "pattern_confidence": 0.90, '
            '"suggested_name": "...", "notes": "..."}'
        )

        completion = self.groq_client.chat.completions.create(
            model=model_name,
            messages=[
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": prompt},
                        {
                            "type": "image_url",
                            "image_url": {"url": f"data:image/jpeg;base64,{b64_image}"},
                        },
                    ],
                }
            ],
            response_format={"type": "json_object"},
        )

        data = json.loads(completion.choices[0].message.content)

        category = data.get("category", "other")
        if category not in valid_categories:
            category = "other"

        return {
            "category": category,
            "category_confidence": round(float(data.get("category_confidence", 0.9)), 3),
            "color": (data.get("color") or "").strip(),
            "pattern": (data.get("pattern") or "Plain").strip(),
            "pattern_confidence": round(float(data.get("pattern_confidence", 0.9)), 3),
            "suggested_name": (data.get("suggested_name") or "").strip(),
            "notes": (data.get("notes") or "").strip(),
        }

    def _extract_dominant_color(self, image: Image.Image) -> str:
        w, h = image.size
        crop_box = (int(w * 0.25), int(h * 0.25), int(w * 0.75), int(h * 0.75))
        cropped = image.crop(crop_box).resize((100, 100))

        pixels = np.array(cropped).reshape(-1, 3)
        kmeans = KMeans(n_clusters=3, n_init=5, random_state=42)
        kmeans.fit(pixels)

        counts = np.bincount(kmeans.labels_)
        r, g, b = kmeans.cluster_centers_[np.argmax(counts)]

        # Use HSV to catch low-saturation neutrals before RGB matching (prevents Navy bias)
        _, s, v = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
        if s < 0.16:
            if v < 0.18:
                return "Black"
            if v < 0.38:
                return "Charcoal"
            if v < 0.78:
                return "Grey"
            return "White"

        dominant_rgb = np.array([r, g, b])
        best_color = "Black"
        min_dist = float("inf")
        for color_name, ref_rgb in COLOR_PALETTE.items():
            dist = np.linalg.norm(dominant_rgb - np.array(ref_rgb))
            if dist < min_dist:
                min_dist = dist
                best_color = color_name

        return best_color

    def analyze(self, image_bytes: bytes) -> dict:
        image = Image.open(io.BytesIO(image_bytes)).convert("RGB")

        if self.mode == "api":
            res = self._classify_with_groq(image)
            color = res["color"] or self._extract_dominant_color(image)
            display_category = res["category"].replace("tshirt", "T-Shirt").title()
            suggested_name = res["suggested_name"] or f"{color} {display_category}"

            return {
                "suggested_name": suggested_name,
                "category": res["category"],
                "category_confidence": res["category_confidence"],
                "color": color,
                "pattern": res["pattern"],
                "pattern_confidence": res["pattern_confidence"],
                "notes": res["notes"],
            }

        # Local GPU mode (FashionCLIP + K-Means)
        self._load_local_model()
        category, category_conf = self._classify_zero_shot(image, CATEGORY_PROMPTS)
        pattern, pattern_conf = self._classify_zero_shot(image, PATTERN_PROMPTS)
        if category_conf < 0.25:
            category = "other"
        color = self._extract_dominant_color(image)

        display_category = category.replace("tshirt", "T-Shirt").title()
        return {
            "suggested_name": f"{color} {display_category}",
            "category": category,
            "category_confidence": category_conf,
            "color": color,
            "pattern": pattern,
            "pattern_confidence": pattern_conf,
            "notes": "",
        }


analyzer = ClothingAnalyzer()