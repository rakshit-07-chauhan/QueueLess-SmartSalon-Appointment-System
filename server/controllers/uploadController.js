const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const AppError = require('../utils/appError');
const asyncHandler = require('../utils/asyncHandler');

const UPLOADS_DIR = path.join(__dirname, '../uploads');
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

// Magic bytes signatures
const MAGIC_NUMBERS = {
  jpg: Buffer.from([0xFF, 0xD8, 0xFF]),
  png: Buffer.from([0x89, 0x50, 0x4E, 0x47]),
  webp: Buffer.from([0x52, 0x49, 0x46, 0x46]) // "RIFF"
};

/**
 * Validate image buffer headers to prevent disguised executables / SVGs / scripts
 */
function validateImageMagicBytes(buffer) {
  if (!buffer || buffer.length < 12) return null;

  // Check JPEG
  if (buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) {
    return 'jpg';
  }

  // Check PNG
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47) {
    return 'png';
  }

  // Check WebP: bytes 0-3 "RIFF", bytes 8-11 "WEBP"
  if (
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'webp';
  }

  return null;
}

/**
 * @desc    Upload an image (JPEG, PNG, WebP) with strict type & size validation
 * @route   POST /api/upload/image
 * @access  Private (Shopkeeper, Admin)
 */
const uploadImage = asyncHandler(async (req, res, next) => {
  const { imageBase64, filename: clientFilename } = req.body;

  if (!imageBase64 || typeof imageBase64 !== 'string') {
    return next(new AppError('imageBase64 string is required.', 400));
  }

  // Reject potential SVG injection or script embedding in data URI
  if (imageBase64.includes('image/svg') || imageBase64.includes('<svg') || imageBase64.includes('<script')) {
    return next(new AppError('SVG and script files are not permitted for security reasons.', 400));
  }

  // Extract base64 payload
  const matches = imageBase64.match(/^data:image\/([a-zA-Z+]+);base64,(.+)$/);
  const base64Data = matches ? matches[2] : imageBase64;

  const buffer = Buffer.from(base64Data, 'base64');

  // Validate size
  if (buffer.length > MAX_FILE_SIZE) {
    return next(new AppError(`File exceeds maximum permitted size of 5 MB (size: ${(buffer.length / (1024 * 1024)).toFixed(2)} MB).`, 400));
  }

  // Validate magic bytes
  const detectedExt = validateImageMagicBytes(buffer);
  if (!detectedExt) {
    return next(new AppError('Invalid image format. Only authentic JPEG, PNG, and WebP images are permitted.', 400));
  }

  // Ensure uploads directory exists
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }

  // Generate safe random hex filename to prevent directory traversal
  const safeFilename = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${detectedExt}`;
  const filePath = path.join(UPLOADS_DIR, safeFilename);

  fs.writeFileSync(filePath, buffer);

  const publicUrl = `/uploads/${safeFilename}`;

  res.status(201).json({
    success: true,
    message: 'Image uploaded and validated successfully.',
    url: publicUrl,
    filename: safeFilename,
    sizeBytes: buffer.length
  });
});

module.exports = {
  uploadImage
};
