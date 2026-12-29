const $ = id => document.getElementById('background-'+id);
const dialog = $('dialog'), fileInput = $('file'), run = $('run'), status = $('status');
const original = $('original'), preview = $('preview'), download = $('result');
const mode = $('mode'), color = $('color'), tolerance = $('tolerance');
const inferenceSize = 320;
let sourceURL, outputURL, file, version = 0, worker, busy = false;
const surface = document.createElement('canvas');
const context = surface.getContext('2d',{willReadFrequently:true});

$('open').onclick = () => dialog.showModal();
dialog.addEventListener('close',() => {
  version++;
  worker?.terminate();
  worker = undefined;
  busy = false;
  fileInput.disabled = mode.disabled = color.disabled = tolerance.disabled = false;
  file = undefined;
  fileInput.value = '';
  if (sourceURL) URL.revokeObjectURL(sourceURL);
  sourceURL = undefined;
  original.removeAttribute('src');
  surface.width = surface.height = 1;
  discardOutput();
  $('previews').hidden = true;
  run.disabled = true;
  status.textContent = '';
});

function discardOutput() {
  if (outputURL) URL.revokeObjectURL(outputURL);
  outputURL = undefined;
  preview.removeAttribute('src');
  download.removeAttribute('href');
  download.hidden = $('output').hidden = true;
}

function sample(x,y) {
  const data = context.getImageData(x,y,1,1).data;
  color.value = '#'+Array.from(data.slice(0,3),value=>value.toString(16).padStart(2,'0')).join('');
}

fileInput.addEventListener('change',async () => {
  const current = ++version;
  discardOutput();
  if (sourceURL) URL.revokeObjectURL(sourceURL);
  sourceURL = undefined;
  file = undefined;
  run.disabled = true;
  $('previews').hidden = true;
  const chosen = fileInput.files[0];
  if (!chosen) { status.textContent = ''; return; }
  if (chosen.size > 40*1024*1024) { status.textContent = 'Choose an image smaller than 40 MB.'; return; }
  sourceURL = URL.createObjectURL(chosen);
  original.src = sourceURL;
  status.textContent = 'Opening image…';
  try {
    await original.decode();
    if (current !== version) return;
    const width = original.naturalWidth, height = original.naturalHeight;
    if (width*height > 24000000 || Math.max(width,height)>10000) {
      throw new Error('Choose an image under 24 megapixels with sides of 10,000 px or less.');
    }
    surface.width = width; surface.height = height;
    context.drawImage(original,0,0);
    sample(0,0);
    file = chosen;
    $('previews').hidden = false;
    run.disabled = busy;
    status.textContent = width+' × '+height+' px. Ready.';
  } catch (error) {
    if (current === version) status.textContent = error.message || 'This image could not be opened.';
  }
});

mode.addEventListener('change',() => {
  const manual = mode.value === 'color';
  $('controls').hidden = !manual;
  $('sampler').disabled = !manual;
  discardOutput();
});
for (const control of [color,tolerance]) control.addEventListener('input',discardOutput);
$('sampler').addEventListener('click',event => {
  if (!file) return;
  const box = original.getBoundingClientRect();
  const scale = Math.min(box.width/surface.width, box.height/surface.height);
  const x = Math.floor((event.clientX-box.left-(box.width-surface.width*scale)/2)/scale);
  const y = Math.floor((event.clientY-box.top-(box.height-surface.height*scale)/2)/scale);
  if (x>=0 && y>=0 && x<surface.width && y<surface.height) {
    sample(x,y);
    discardOutput();
  }
});

function autoMask(current) {
  const input = document.createElement('canvas');
  input.width = input.height = inferenceSize;
  const pixels = input.getContext('2d');
  pixels.drawImage(surface,0,0,inferenceSize,inferenceSize);
  const buffer = pixels.getImageData(0,0,inferenceSize,inferenceSize).data.buffer;
  return new Promise((resolve,reject) => {
    worker ??= new Worker('/background-worker.js?v=20261229021028', {type:'module'});
    worker.onmessage = ({data}) => {
      if (data.status) { if (current===version) status.textContent = data.status; return; }
      if (data.error) reject(new Error(data.error));
      else resolve(new Uint8ClampedArray(data.mask));
    };
    worker.onerror = () => {
      worker?.terminate();
      worker = undefined;
      reject(new Error('The subject detector could not start.'));
    };
    worker.postMessage(buffer,[buffer]);
  });
}

function applyMask(mask) {
  const layer = document.createElement('canvas');
  layer.width = layer.height = inferenceSize;
  const layerContext = layer.getContext('2d');
  const white = layerContext.createImageData(inferenceSize,inferenceSize);
  for (let i=0;i<mask.length;i++) white.data[i*4+3] = mask[i];
  layerContext.putImageData(white,0,0);
  context.save();
  context.globalCompositeOperation = 'destination-in';
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(layer,0,0,surface.width,surface.height);
  context.restore();
}

function removeColor() {
  const frame = context.getImageData(0,0,surface.width,surface.height);
  const pixels = frame.data;
  const value = Number.parseInt(color.value.slice(1),16);
  const red = value >> 16, green = (value >> 8) & 255, blue = value & 255;
  const threshold = Number(tolerance.value);
  for (let i=0;i<pixels.length;i+=4) {
    const distance = Math.hypot(pixels[i]-red,pixels[i+1]-green,pixels[i+2]-blue)/Math.sqrt(3);
    const coverage = Math.max(0,Math.min(1,(distance-threshold)/12));
    pixels[i+3] *= coverage;
  }
  context.putImageData(frame,0,0);
}

run.onclick = async () => {
  if (!file || busy) return;
  const current = version, automatic = mode.value==='auto';
  discardOutput();
  busy = fileInput.disabled = mode.disabled = color.disabled = tolerance.disabled = run.disabled = true;
  status.textContent = automatic ? 'Loading the subject detector…' : 'Removing the selected colour…';
  try {
    context.clearRect(0,0,surface.width,surface.height);
    context.drawImage(original,0,0);
    if (automatic) {
      const mask = await autoMask(current);
      if (current !== version) return;
      applyMask(mask);
    } else removeColor();
    const png = await new Promise(resolve=>surface.toBlob(resolve,'image/png'));
    if (current !== version) return;
    if (!png) throw new Error('PNG export failed.');
    outputURL = URL.createObjectURL(png);
    preview.src = download.href = outputURL;
    download.download = (file.name.replace(/\.[^.]+$/,'') || 'image')+'-transparent.png';
    download.hidden = $('output').hidden = false;
    status.textContent = surface.width+' × '+surface.height+' px · Transparent PNG ready.';
  } catch {
    if (current === version) status.textContent = automatic ? 'Automatic removal failed. Try again, or switch to Remove a solid colour.' : 'Could not export this image.';
  } finally {
    if (current === version) {
      busy = fileInput.disabled = mode.disabled = color.disabled = tolerance.disabled = false;
      run.disabled = !file;
    }
  }
};
