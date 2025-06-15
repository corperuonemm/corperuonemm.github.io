
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import axios from 'axios';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const imageUrl = searchParams.get('url');

  if (!imageUrl) {
    return new NextResponse(JSON.stringify({ error: 'Image URL is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const response = await axios.get(imageUrl, { responseType: 'arraybuffer' });
    const base64 = Buffer.from(response.data, 'binary').toString('base64');
    const mimeType = response.headers['content-type'] || 'image/png'; // Default to png if not specified
    const dataUrl = `data:${mimeType};base64,${base64}`;

    return new NextResponse(JSON.stringify({ dataUrl }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });

  } catch (error: any) {
    let errorMessage = 'Failed to fetch or convert image';
    if (error.response) {
      // The request was made and the server responded with a status code
      // that falls out of the range of 2xx
      errorMessage = `Error fetching image from external source: Status ${error.response.status}`;
      console.error('Proxy Error - Response Status:', error.response.status);
      console.error('Proxy Error - Response Headers:', error.response.headers);
      // console.error('Proxy Error - Response Data:', error.response.data); // Might be binary
    } else if (error.request) {
      // The request was made but no response was received
      errorMessage = 'Error fetching image: No response received from external source';
      console.error('Proxy Error - No response:', error.request);
    } else {
      // Something happened in setting up the request that triggered an Error
      errorMessage = `Error fetching image: ${error.message}`;
      console.error('Proxy Error - Setup error:', error.message);
    }
    console.error('Full proxy error object:', error);
    return new NextResponse(JSON.stringify({ error: errorMessage, detail: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
