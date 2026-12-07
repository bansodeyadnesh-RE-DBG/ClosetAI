import re
from itertools import product

TOPS = {"tshirt", "shirt", "hoodie", "sweater"}
BOTTOMS = {"jeans", "trousers", "shorts", "skirt"}
OUTERWEAR = {"jacket"}
SHOES = {"shoes"}
ONE_PIECE = {"dress"}

NEUTRALS = {"black", "white", "grey", "gray", "beige", "navy", "brown", "olive"}

COMPLEMENTARY_PAIRS = {
    frozenset({"blue", "beige"}),
    frozenset({"blue", "brown"}),
    frozenset({"light blue", "white"}),
    frozenset({"navy", "beige"}),
    frozenset({"olive", "black"}),
    frozenset({"olive", "beige"}),
    frozenset({"maroon", "black"}),
    frozenset({"maroon", "beige"}),
    frozenset({"green", "beige"}),
    frozenset({"pink", "white"}),
    frozenset({"red", "black"}),
}

OCCASION_RULES = {
    "casual": {"tshirt", "hoodie", "jeans", "shorts", "shoes", "jacket", "sweater", "dress"},
    "formal": {"shirt", "trousers", "jacket", "shoes", "dress", "skirt"},
    "smart_casual": {"shirt", "tshirt", "trousers", "jeans", "jacket", "sweater", "shoes", "dress"},
    "streetwear": {"tshirt", "hoodie", "jacket", "jeans", "shorts", "shoes"},
}

WEATHER_RULES = {
    "hot": {
        "preferred": {"tshirt", "shirt", "shorts", "skirt", "dress"},
        "avoid": {"hoodie", "sweater", "jacket"},
    },
    "mild": {
        "preferred": {"tshirt", "shirt", "jeans", "trousers", "jacket", "dress"},
        "avoid": set(),
    },
    "cold": {
        "preferred": {"hoodie", "sweater", "jacket", "jeans", "trousers"},
        "avoid": {"shorts", "skirt"},
    },
}


def _norm(value: str | None) -> str:
    return (value or "").strip().lower()


def _normalize_weather(weather: str | None) -> str:
    normalized = _norm(weather)
    if normalized in WEATHER_RULES:
        return normalized

    temperature_match = re.search(r"(-?\d+(?:\.\d+)?)\s*°\s*c", normalized)
    humidity_match = re.search(r"(\d+(?:\.\d+)?)\s*%\s*humidity", normalized)
    temperature = float(temperature_match.group(1)) if temperature_match else None
    humidity = float(humidity_match.group(1)) if humidity_match else None

    if "snow" in normalized or "cold" in normalized or (
        temperature is not None and temperature <= 10
    ):
        return "cold"

    if (
        "hot" in normalized
        or "warm" in normalized
        or re.search(r"\bhumid\b", normalized) is not None
        or (temperature is not None and temperature >= 25)
        or (humidity is not None and humidity >= 70)
    ):
        return "hot"

    return "mild"


def _score_outfit(items: list[dict], occasion: str, weather: str) -> tuple[int, list[str]]:
    score = 60
    reasons = []

    categories = {_norm(i.get("category")) for i in items}
    colors = [_norm(i.get("color")) for i in items if _norm(i.get("color"))]
    patterns = [_norm(i.get("pattern")) for i in items if _norm(i.get("pattern"))]

    # 1. Color harmony
    non_neutrals = [c for c in colors if c not in NEUTRALS]
    unique_colors = set(colors)

    if len(non_neutrals) <= 1:
        score += 15
        reasons.append("Balanced neutral palette that pairs cleanly.")
    elif len(unique_colors) >= 2 and any(
        frozenset({c1, c2}) in COMPLEMENTARY_PAIRS
        for i, c1 in enumerate(colors)
        for c2 in colors[i + 1 :]
    ):
        score += 15
        reasons.append("Strong complementary color pairing.")
    elif len(set(non_neutrals)) >= 3:
        score -= 15
        reasons.append("Multiple bright colors may clash.")

    # 2. Pattern balance
    busy_patterns = [p for p in patterns if p not in {"", "plain", "solid", "denim"}]
    if len(busy_patterns) == 1:
        score += 10
        reasons.append("Single focal pattern balanced by solid pieces.")
    elif len(busy_patterns) > 1:
        score -= 15
        reasons.append("Multiple competing patterns.")

    # 3. Occasion fit
    allowed_occ = OCCASION_RULES.get(occasion, OCCASION_RULES["casual"])
    occ_matches = sum(1 for c in categories if c in allowed_occ)
    if occ_matches == len(categories):
        score += 15
        reasons.append(f"Well-suited for a {occasion.replace('_', ' ')} setting.")
    else:
        score -= 10

    # 4. Weather fit
    w_rule = WEATHER_RULES.get(weather, WEATHER_RULES["mild"])
    if categories & w_rule["avoid"]:
        score -= 20
        reasons.append(f"Some pieces may feel uncomfortable in {weather} weather.")
    elif categories & w_rule["preferred"]:
        score += 10
        reasons.append(f"Appropriate layering for {weather} weather.")

    final_score = max(0, min(100, score))
    return final_score, reasons[:3]


def generate_outfits(
    items: list[dict],
    occasion: str = "casual",
    weather: str | None = None,
    limit: int = 3,
) -> list[dict]:
    weather = _normalize_weather(weather)

    tops = [i for i in items if _norm(i.get("category")) in TOPS]
    bottoms = [i for i in items if _norm(i.get("category")) in BOTTOMS]
    outerwear = [i for i in items if _norm(i.get("category")) in OUTERWEAR]
    shoes = [i for i in items if _norm(i.get("category")) in SHOES]
    dresses = [i for i in items if _norm(i.get("category")) in ONE_PIECE]

    shoe_options = shoes if shoes else [None]
    outer_options = ([None] + outerwear) if weather != "hot" else [None]

    candidates = []

    # Standard Top + Bottom combinations
    for top, bottom, shoe, outer in product(tops, bottoms, shoe_options, outer_options):
        combo = [i for i in (top, bottom, outer, shoe) if i is not None]
        score, reasons = _score_outfit(combo, occasion, weather)
        candidates.append({"score": score, "reasons": reasons, "items": combo})

    # One-piece Dress combinations
    for dress, shoe, outer in product(dresses, shoe_options, outer_options):
        combo = [i for i in (dress, outer, shoe) if i is not None]
        score, reasons = _score_outfit(combo, occasion, weather)
        candidates.append({"score": score, "reasons": reasons, "items": combo})

    candidates.sort(key=lambda x: x["score"], reverse=True)
    return candidates[:limit]