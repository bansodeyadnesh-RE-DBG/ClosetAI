import base64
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

COLOR_PALETTE = {
    "Black": (25, 25, 25),
    "White": (240, 240, 240),
    "Grey": (128, 128, 128),
    "Navy": (25, 42, 86),
    "Blue": (52, 101, 164),
    "Light Blue": (135, 185, 225),
    "Red": (180, 35, 35),
    "Maroon": (110, 25, 35),
    "Green": (45, 115, 65),
    "Olive": (105, 115, 65),
    "Beige": (215, 200, 170),
    "Brown": (120, 75, 45),
    "Yellow": (225, 195, 55),
    "Orange": (220, 115, 40),
    "Pink": (225, 150, 175),
    "Purple": (115, 65, 145),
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

    def _classify_with_groq(self, image: Image.Image) -> tuple[str, float, str, float]:
        from groq import Groq

        if self.groq_client is None:
            # Automatically reads GROQ_API_KEY from environment variables
            self.groq_client = Groq(api_key=os.getenv("GROQ_API_KEY"))

        model_name = os.getenv("GROQ_MODEL", "qwen/qwen3.8-27b")
        valid_categories = list(CATEGORY_PROMPTS.keys()) + ["other"]
        valid_patterns = list(PATTERN_PROMPTS.keys())

        # Resize copy to keep base64 payload small and fast
        resized = image.copy()
        resized.thumbnail((1024, 1024))
        buffer = io.BytesIO()
        resized.save(buffer, format="JPEG", quality=85)
        b64_image = base64.b64encode(buffer.getvalue()).decode("utf-8")

        prompt = (
            "Classify the main clothing item in this image. "
            f"Choose category strictly from: {valid_categories}. "
            f"Choose pattern strictly from: {valid_patterns}. "
            'Return ONLY a JSON object: {"category": "...", "category_confidence": 0.95, '
            '"pattern": "...", "pattern_confidence": 0.90}'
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

        pattern = data.get("pattern", "Plain")
        if pattern not in valid_patterns:
            pattern = "Plain"

        return (
            category,
            round(float(data.get("category_confidence", 0.9)), 3),
            pattern,
            round(float(data.get("pattern_confidence", 0.9)), 3),
        )

    def _extract_dominant_color(self, image: Image.Image) -> str:
        w, h = image.size
        crop_box = (int(w * 0.25), int(h * 0.25), int(w * 0.75), int(h * 0.75))
        cropped = image.crop(crop_box).resize((100, 100))

        pixels = np.array(cropped).reshape(-1, 3)
        kmeans = KMeans(n_clusters=3, n_init=5, random_state=42)
        kmeans.fit(pixels)

        counts = np.bincount(kmeans.labels_)
        dominant_rgb = kmeans.cluster_centers_[np.argmax(counts)]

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
        color = self._extract_dominant_color(image)

        if self.mode == "api":
            category, category_conf, pattern, pattern_conf = self._classify_with_groq(image)
        else:
            self._load_local_model()
            category, category_conf = self._classify_zero_shot(image, CATEGORY_PROMPTS)
            pattern, pattern_conf = self._classify_zero_shot(image, PATTERN_PROMPTS)
            if category_conf < 0.25:
                category = "other"

        display_category = category.replace("tshirt", "T-Shirt").title()
        suggested_name = f"{color} {display_category}"

        return {
            "suggested_name": suggested_name,
            "category": category,
            "category_confidence": category_conf,
            "color": color,
            "pattern": pattern,
            "pattern_confidence": pattern_conf,
        }


analyzer = ClothingAnalyzer()