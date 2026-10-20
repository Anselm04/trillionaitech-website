export function createFFmpegEncoder({binary='ffmpeg'}={}){
  return {
    kind:'ffmpeg',
    build({concatFile,output,width=1920,height=1080,fps=30,audioFile=null,subtitleFile=null}={}){
      if(!concatFile||!output)throw new TypeError('concatFile and output are required');
      const filter=[`scale=${Number(width)}:${Number(height)}:force_original_aspect_ratio=decrease`,`pad=${Number(width)}:${Number(height)}:(ow-iw)/2:(oh-ih)/2`];
      if(subtitleFile)filter.push(`subtitles=${subtitleFile.replace(/:/g,'\\:')}`);
      const args=['-y','-f','concat','-safe','0','-i',concatFile];
      if(audioFile)args.push('-i',audioFile,'-shortest');
      args.push('-vf',filter.join(','),'-r',String(Number(fps)||30),'-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart');
      if(audioFile)args.push('-c:a','aac','-b:a','160k');
      else args.push('-an');
      args.push(output);
      return {command:binary,args};
    },
  };
}
