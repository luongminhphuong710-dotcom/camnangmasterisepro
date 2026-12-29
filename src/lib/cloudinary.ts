import { v2 as cloudinary, type UploadApiResponse } from "cloudinary";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

const CMS_IMAGE_MAX_SIZE = 1600;

export async function uploadCmsImage(buffer: Buffer, filenameHint: string): Promise<string> {
  const result = await new Promise<UploadApiResponse>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "cms",
        public_id: filenameHint,
        resource_type: "image",
        transformation: [{ width: CMS_IMAGE_MAX_SIZE, height: CMS_IMAGE_MAX_SIZE, crop: "limit" }],
        fetch_format: "auto",
        quality: "auto",
      },
      (error, uploadResult) => {
        if (error || !uploadResult) {
          reject(error ?? new Error("Cloudinary upload failed."));
          return;
        }
        resolve(uploadResult);
      },
    );
    stream.end(buffer);
  });

  return result.secure_url;
}

// Photos owners attach on /ky-gui-can-ho go straight from the browser to
// Cloudinary (free plan), never through Vercel. The server only signs the
// upload, fixing the folder and allowed formats; the browser shrinks each photo
// to 1600px before sending it.
export const CONSIGN_UPLOAD_FOLDER = "ky-gui";
const CONSIGN_ALLOWED_FORMATS = "jpg,jpeg,png,webp";

export function signConsignUpload() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) throw new Error("Cloudinary is not configured.");
  const params = {
    allowed_formats: CONSIGN_ALLOWED_FORMATS,
    folder: CONSIGN_UPLOAD_FOLDER,
    tags: "ky-gui-cho-duyet",
    timestamp: Math.round(Date.now() / 1000),
  };
  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    apiKey,
    params,
    signature: cloudinary.utils.api_sign_request(params, apiSecret),
  };
}

export function isConsignImageUrl(url: string) {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  if (!cloudName) return false;
  const prefix = `https://res.cloudinary.com/${cloudName}/image/upload/`;
  return url.startsWith(prefix) && /^[\w\-./]+$/.test(url.slice(prefix.length)) && !url.includes("..");
}
