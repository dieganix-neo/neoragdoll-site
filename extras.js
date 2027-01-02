(()=>{const $=s=>document.querySelector(s);function close(d){d.classList.add('closing');setTimeout(()=>{d.close();d.classList.remove('closing');},180);}for(const d of document.querySelectorAll('dialog')){d.addEventListener('cancel',e=>{e.preventDefault();close(d);});}const first=$('#close');if(first)first.onclick=()=>close(document.querySelector('dialog'));for(const name of ['compress','video']){$('#'+name+'-open').onclick=()=>$('#'+name+'-dialog').showModal();$('#'+name+'-dialog .dismiss').onclick=()=>close($('#'+name+'-dialog'));}
let outputURL;$('#compress-run').onclick=async()=>{const f=$('#compress-file').files[0],target=Number($('#target-size').value)*1024,status=$('#compress-status'),link=$('#compress-result');if(!f||!Number.isFinite(target)||target<1024){status.textContent='Choose an image and a target of at least 1 KB.';return;}link.hidden=true;status.textContent='Compressing…';let source;try{if(f.size>40e6)throw Error('Choose a file smaller than 40 MB.');if(!f.type.startsWith('image/')){if(!window.CompressionStream)throw Error('This browser does not support GZIP compression.');const compressed=await new Response(f.stream().pipeThrough(new CompressionStream('gzip'))).blob();if(outputURL)URL.revokeObjectURL(outputURL);outputURL=URL.createObjectURL(compressed);link.href=outputURL;link.download=f.name+'.gz';link.textContent='Download compressed file';link.hidden=false;status.textContent=(compressed.size/1024).toFixed(1)+' KB'+(compressed.size>target?' · Target cannot be reached with lossless compression.':' · Within target');return;}source=URL.createObjectURL(f);const img=new Image();img.src=source;await img.decode();const c=document.createElement('canvas');let scale=Math.min(1,3000/Math.max(img.width,img.height)),blob;for(let n=0;n<16;n++){c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));c.getContext('2d').drawImage(img,0,0,c.width,c.height);let lo=.05,hi=.95,best=null;for(let i=0;i<8;i++){let q=(lo+hi)/2;blob=await new Promise(r=>c.toBlob(r,'image/webp',q));if(!blob)throw Error('Encoding failed.');if(blob.size<=target){best=blob;lo=q;}else hi=q;}if(best){blob=best;break;}scale*=.75;}if(blob.size>target)throw Error('Could not reach this size. Try a larger target.');if(outputURL)URL.revokeObjectURL(outputURL);outputURL=URL.createObjectURL(blob);link.href=outputURL;link.download=f.name.replace(/\.[^.]+$/,'')+'-compressed.'+(blob.type==='image/webp'?'webp':'png');link.textContent='Download compressed image';link.hidden=false;status.textContent=`${(blob.size/1024).toFixed(1)} KB · ${c.width} × ${c.height}`;}catch(e){status.textContent=e.message;}finally{if(source)URL.revokeObjectURL(source);}};
$('#video-run').onclick=async()=>{
 const f=$('#video-file').files[0],s=$('#video-status'),b=$('#video-run'),a=$('#video-result');
 if(!f||!f.size){s.textContent='Choose a video.';return;}
 const type=f.type||({mp4:'video/mp4',webm:'video/webm',mov:'video/quicktime'}[f.name.split('.').pop().toLowerCase()]);
 if(!['video/mp4','video/webm','video/quicktime'].includes(type)){s.textContent='Choose MP4, WebM or MOV.';return;}
 if(f.size>200*1024*1024){s.textContent='Videos can be up to 200 MB.';return;}
 const password=$('#video-password').value;if(!password){s.textContent='Enter the upload password.';$('#video-password').focus();return;}
 b.disabled=true;s.textContent='Starting upload…';a.hidden=true;let upload;
 const call=async(url,options)=>{const r=await fetch(url,options);let data;try{data=await r.json();}catch{throw Error('The hosting service could not accept this upload.');}if(!r.ok)throw Error(data.error||'Upload failed');return data;};
 try{
  upload=await call('/api/videos',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type,password})});
  const base='/api/videos/'+upload.id,query='?uploadId='+encodeURIComponent(upload.uploadId);
  const chunkSize=Math.max(8*1024*1024,Math.ceil(f.size/10000)),parts=[];
  for(let start=0;start<f.size;start+=chunkSize){
   const part=parts.length+1,chunk=f.slice(start,Math.min(f.size,start+chunkSize));
   let result;
   for(let attempt=0;attempt<3;attempt++){try{result=await call(base+'/part'+query+'&part='+part,{method:'PUT',body:chunk});break;}catch(e){if(attempt===2)throw e;}}
   parts.push(result);s.textContent='Uploading… '+Math.round(Math.min(f.size,start+chunkSize)/f.size*100)+'%';
  }
  s.textContent='Finishing upload…';
  const data=await call(base+'/complete'+query,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({parts})});
  a.href=data.url;a.textContent=data.url;a.hidden=false;s.textContent='Your video link is ready. It expires in 7 days.';
 }catch(e){s.textContent=e.message;if(upload)fetch('/api/videos/'+upload.id+'/abort?uploadId='+encodeURIComponent(upload.uploadId),{method:'POST'}).catch(()=>{});}
 finally{b.disabled=false;}
};
})();
