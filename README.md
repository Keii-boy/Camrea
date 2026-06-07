# Camrea
# 📷 CAM·DETECT — Camera Storage Detect

A browser-based app that captures images from your webcam, uploads them to **Google Cloud Storage**, and runs **Vision API** person detection — drawing red bounding boxes around detected people in real time.

---

## 🖥️ Demo

![Demo Screenshot](https://via.placeholder.com/900x400?text=CAM+DETECT+Screenshot)

---

## ✨ Features

- 📸 **Live webcam capture** via browser
- ☁️ **Upload to Google Cloud Storage** (GCS)
- 🔍 **Person detection** using Google Cloud Vision API
- 🟥 **Red bounding boxes** drawn over detected people
- 🏷️ **Label detection** for other objects in the scene
- 📋 **Live log output** in the UI

---

## 📁 File Structure

```
.
├── index.html   # HTML structure
├── style.css    # All styles
├── app.js       # Camera, GCS upload, Vision API logic
└── README.md
```

---

## ⚙️ Setup

### 1. Clone the repository

```bash
git clone https://github.com/YOUR_USERNAME/YOUR_REPO_NAME.git
cd YOUR_REPO_NAME
```

### 2. Set your credentials in `app.js`

Open `app.js` and fill in your values at the top of the file:

```js
const GCS_BUCKET = 'YOUR_BUCKET_NAME';   // e.g. 'my-camera-bucket'
const API_KEY    = 'YOUR_API_KEY';       // GCS + Vision API key
```

### 3. Open `index.html` in your browser

No build step needed. Just open the file directly or serve it with any static server:

```bash
# Python
python -m http.server 8080

# Node.js (npx)
npx serve .
```

Then visit `http://localhost:8080`.

---

## ☁️ Google Cloud Setup

### Enable APIs

In [Google Cloud Console](https://console.cloud.google.com/), enable:

- **Cloud Storage API**
- **Cloud Vision API**

### Create an API Key

1. Go to **APIs & Services → Credentials**
2. Click **Create Credentials → API Key**
3. (Recommended) Restrict the key to Cloud Storage and Vision API only

### Create a GCS Bucket

1. Go to **Cloud Storage → Buckets → Create**
2. Note the bucket name — this goes into `app.js`

### Configure CORS on the bucket

The browser needs permission to upload directly to GCS. Save the following as `cors.json` and apply it:

```json
[
  {
    "origin": ["*"],
    "method": ["GET", "POST", "PUT"],
    "responseHeader": ["Content-Type"],
    "maxAgeSeconds": 3600
  }
]
```

```bash
gcloud storage buckets update gs://YOUR_BUCKET_NAME --cors-file=cors.json
```

> For production, replace `"*"` in `origin` with your actual domain.

---

## 🚀 How to Use

1. Open the app in your browser
2. Click **▶ カメラ起動** to start the webcam
3. Click **📷 撮影 & アップロード** to:
   - Capture a frame
   - Upload it to GCS
   - Analyze it with Vision API
   - Display red boxes around detected people

---

## 🔒 Security Notes

- **Never commit your API key** to a public repository
- Move credentials to a backend or use environment variables for production
- Restrict your API key in Google Cloud Console to reduce abuse risk
- Consider adding `.gitignore` to exclude any config files with secrets:

```
# .gitignore
config.js
secrets.js
```

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Frontend | HTML / CSS / Vanilla JS |
| Storage | Google Cloud Storage |
| AI | Google Cloud Vision API |
| Camera | Browser `getUserMedia` API |

---

## 📄 License

MIT License — free to use and modify.
