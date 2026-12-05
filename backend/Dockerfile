FROM python:3.11-slim

# Hugging Face Spaces runs as user 1000; set writable cache for FashionCLIP
ENV HF_HOME=/tmp/huggingface

WORKDIR /app

# Install CPU-only PyTorch first to keep the image small
RUN pip install --no-cache-dir torch torchvision --index-url https://download.pytorch.org/whl/cpu

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Hugging Face Spaces requires port 7860
EXPOSE 7860

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "7860"]