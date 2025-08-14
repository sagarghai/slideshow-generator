# AI Slideshow Video Generator

A web application that generates slideshow videos using AI-generated images from Replicate API and optional audio tracks.

## Features

- 🎨 AI-powered image generation using FLUX Schnell model (fast & affordable)
- 🎵 Optional audio track upload
- 🎬 Automatic video slideshow creation
- 📱 Responsive web interface
- ⬇️ Direct video download
- 🧹 Automatic cleanup of temporary files

## Quick Start

1. **Get Replicate API Token**
   - Sign up at https://replicate.com
   - Get your API token from https://replicate.com/account/api-tokens

2. **Install Dependencies**
   ```bash
   npm install
   ```

3. **Set Environment Variables**
   ```bash
   cp .env.example .env
   # Edit .env and add your REPLICATE_API_TOKEN
   ```

4. **Start the Server**
   ```bash
   npm start
   # or for development
   npm run dev
   ```

5. **Open Browser**
   - Go to http://localhost:3000
   - Fill out the form with slide descriptions
   - Optionally upload an audio file
   - Click "Generate Slideshow"
   - Download your video when ready

## Requirements

- Node.js 16+
- FFmpeg (for video processing)
- Replicate API account

## API Model Used

- **FLUX Schnell** by Black Forest Labs
  - Fast generation (~1-4 seconds per image)
  - Cost-effective ($0.003 per image)
  - High quality 16:9 aspect ratio images
  - Optimized for speed with good results

## How It Works

1. User submits slide descriptions via web form
2. Server generates images using Replicate's FLUX Schnell model
3. Images are downloaded and stored temporarily
4. FFmpeg creates video slideshow with optional audio
5. Generated video is sent to user for download
6. Temporary files are cleaned up automatically

## Cost Estimate

- ~$0.003 per image generated
- 5-slide video = ~$0.015
- 10-slide video = ~$0.03

Very affordable for quick slideshow generation!