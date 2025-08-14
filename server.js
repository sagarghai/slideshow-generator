const express = require('express');
const multer = require('multer');
const Replicate = require('replicate');
const ffmpeg = require('fluent-ffmpeg');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs-extra');
const path = require('path');
const cors = require('cors');

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.static('.'));
app.use(express.json());

const upload = multer({ dest: 'temp/' });

const replicate = new Replicate({
  auth: process.env.REPLICATE_API_TOKEN,
});

fs.ensureDirSync('temp');
fs.ensureDirSync('output');

const cleanup = (files) => {
  files.forEach(file => {
    if (fs.existsSync(file)) {
      fs.unlinkSync(file);
    }
  });
};

const setCleanupTimer = (files, delay = 10 * 60 * 1000) => {
  setTimeout(() => cleanup(files), delay);
};

app.post('/generate-slideshow', upload.single('audio'), async (req, res) => {
  const sessionId = uuidv4();
  const tempFiles = [];
  
  try {
    console.log('Starting slideshow generation...');
    
    const slideCount = parseInt(req.body.slideCount) || 5;
    const slidePrompts = [];
    
    for (let i = 1; i <= slideCount; i++) {
      const prompt = req.body[`slide${i}`];
      if (prompt) {
        slidePrompts.push(prompt);
      }
    }
    
    if (slidePrompts.length === 0) {
      return res.status(400).json({ error: 'No slide prompts provided' });
    }
    
    console.log(`Generating ${slidePrompts.length} images...`);
    
    const imagePromises = slidePrompts.map(async (prompt, index) => {
      try {
        console.log(`Generating image ${index + 1}: ${prompt}`);
        
        const output = await replicate.run(
          "black-forest-labs/flux-schnell",
          {
            input: {
              prompt: prompt,
              go_fast: true,
              megapixels: "1",
              num_outputs: 1,
              aspect_ratio: "16:9",
              output_format: "jpg",
              output_quality: 80
            }
          }
        );
        
        const imageUrl = Array.isArray(output) ? output[0] : output;
        
        const response = await fetch(imageUrl);
        const buffer = await response.buffer();
        
        const imagePath = path.join('temp', `${sessionId}_image_${index}.jpg`);
        await fs.writeFile(imagePath, buffer);
        tempFiles.push(imagePath);
        
        console.log(`Image ${index + 1} saved to ${imagePath}`);
        return imagePath;
        
      } catch (error) {
        console.error(`Error generating image ${index + 1}:`, error);
        throw new Error(`Failed to generate image ${index + 1}: ${error.message}`);
      }
    });
    
    const imagePaths = await Promise.all(imagePromises);
    console.log('All images generated successfully');
    
    const outputPath = path.join('output', `slideshow_${sessionId}.mp4`);
    tempFiles.push(outputPath);
    
    console.log('Creating video slideshow...');
    
    await new Promise((resolve, reject) => {
      let ffmpegCommand = ffmpeg();
      
      imagePaths.forEach((imagePath, index) => {
        ffmpegCommand = ffmpegCommand.input(imagePath);
      });
      
      if (req.file) {
        const audioPath = req.file.path;
        tempFiles.push(audioPath);
        ffmpegCommand = ffmpegCommand.input(audioPath);
      }
      
      const slideDuration = req.file ? null : 3;
      
      let filterComplex = imagePaths.map((_, index) => {
        return `[${index}:v]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,setpts=PTS-STARTPTS,fps=30[v${index}]`;
      }).join(';');
      
      if (!req.file) {
        filterComplex += ';' + imagePaths.map((_, index) => {
          return `[v${index}]tpad=stop_mode=clone:stop_duration=${slideDuration}[vpad${index}]`;
        }).join(';');
        
        const concatInputs = imagePaths.map((_, index) => `[vpad${index}]`).join('');
        filterComplex += `;${concatInputs}concat=n=${imagePaths.length}:v=1[outv]`;
      } else {
        const concatInputs = imagePaths.map((_, index) => `[v${index}]`).join('');
        filterComplex += `;${concatInputs}concat=n=${imagePaths.length}:v=1[outv]`;
      }
      
      ffmpegCommand
        .complexFilter(filterComplex)
        .outputOptions([
          '-map', '[outv]',
          '-c:v', 'libx264',
          '-preset', 'medium',
          '-crf', '23',
          '-pix_fmt', 'yuv420p'
        ]);
      
      if (req.file) {
        ffmpegCommand.outputOptions([
          `-map`, `${imagePaths.length}:a`,
          '-c:a', 'aac',
          '-b:a', '128k',
          '-shortest'
        ]);
      }
      
      ffmpegCommand
        .output(outputPath)
        .on('start', (commandLine) => {
          console.log('FFmpeg started:', commandLine);
        })
        .on('progress', (progress) => {
          console.log('Processing: ' + progress.percent + '% done');
        })
        .on('end', () => {
          console.log('Video created successfully');
          resolve();
        })
        .on('error', (err) => {
          console.error('FFmpeg error:', err);
          reject(err);
        })
        .run();
    });
    
    const videoBuffer = await fs.readFile(outputPath);
    
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Disposition', `attachment; filename="slideshow_${sessionId}.mp4"`);
    res.send(videoBuffer);
    
    setCleanupTimer(tempFiles);
    console.log('Slideshow generation completed successfully');
    
  } catch (error) {
    console.error('Error in slideshow generation:', error);
    cleanup(tempFiles);
    res.status(500).json({ 
      error: 'Failed to generate slideshow', 
      details: error.message 
    });
  }
});

app.get('/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

const server = app.listen(port, () => {
  console.log(`🎬 Slideshow Generator server running at http://localhost:${port}`);
  console.log('Make sure to set REPLICATE_API_TOKEN environment variable');
});

process.on('SIGTERM', () => {
  console.log('Received SIGTERM, cleaning up...');
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  console.log('Received SIGINT, cleaning up...');
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});