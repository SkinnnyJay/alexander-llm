declare module "youtube-transcript/dist/youtube-transcript.esm.js" {
  export const YoutubeTranscript: {
    fetchTranscript(videoId: string): Promise<Array<{ text: string }>>
  }
}
