import io
import numpy as np
import torch
from PIL import Image
from sklearn.cluster import KMeans
from transformers import CLIPModel, CLIPProcessor

MODEL_ID = "patrickjohncyh/fashion-clip"

# Maps natural-language prompts directly to your Wardrobe.jsx category values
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

# Standard fashion color palette (RGB)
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
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self.model = None
        self.processor = None

    def _load_model(self):
        if self.model is None:
            print(f"Loading {MODEL_ID} on {self.device}...")
            self.processor = CLIPProcessor.from_pretrained(MODEL_ID)
            self.model = CLIPModel.from_pretrained(MODEL_ID).to(self.device)
            self.model.eval()

    def _classify_zero_shot(self, image: Image.Image, prompt_map: dict[str, str]):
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

    def _extract_dominant_color(self, image: Image.Image) -> str:
        # Center-crop 50% of the image to focus on the garment and ignore background
        w, h = image.size
        crop_box = (int(w * 0.25), int(h * 0.25), int(w * 0.75), int(h * 0.75))
        cropped = image.crop(crop_box).resize((100, 100))

        pixels = np.array(cropped).reshape(-1, 3)

        kmeans = KMeans(n_clusters=3, n_init=5, random_state=42)
        kmeans.fit(pixels)

        # Pick the cluster with the most pixels
        counts = np.bincount(kmeans.labels_)
        dominant_rgb = kmeans.cluster_centers_[np.argmax(counts)]

        # Match to nearest named fashion color
        best_color = "Black"
        min_dist = float("inf")
        for color_name, ref_rgb in COLOR_PALETTE.items():
            dist = np.linalg.norm(dominant_rgb - np.array(ref_rgb))
            if dist < min_dist:
                min_dist = dist
                best_color = color_name

        return best_color

    def analyze(self, image_bytes: bytes) -> dict:
        self._load_model()

        image = Image.open(io.BytesIO(image_bytes)).convert("RGB")

        category, category_conf = self._classify_zero_shot(image, CATEGORY_PROMPTS)
        pattern, pattern_conf = self._classify_zero_shot(image, PATTERN_PROMPTS)
        color = self._extract_dominant_color(image)

        # Fallback to "other" if confidence is very low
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


# Singleton instance so the model loads once and stays in VRAM
analyzer = ClothingAnalyzer()