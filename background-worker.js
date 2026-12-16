const runtimeURL = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
const modelURL = 'https://huggingface.co/edgetools/u2netp/resolve/25dee37/u2netp.onnx';
const size = 320;
let engine;

async function loadModel() {
  const ort = await import(runtimeURL + 'ort.wasm.min.mjs');
  ort.env.wasm.wasmPaths = runtimeURL;
  ort.env.wasm.numThreads = 1;
  const session = await ort.InferenceSession.create(modelURL, { executionProviders: ['wasm'] });
  return { ort, session };
}

self.onmessage = async ({data}) => {
  try {
    const {ort, session} = await (engine ??= loadModel().catch(error => { engine = null; throw error; }));
    self.postMessage({ status: 'Detecting the subject…' });
    const pixels = new Uint8ClampedArray(data);
    const count = size * size;
    const channels = new Float32Array(count * 3);
    const means = [.485, .456, .406];
    const deviations = [.229, .224, .225];
    let brightest = 1;
    for (let i = 0; i < pixels.length; i += 4) brightest = Math.max(brightest,pixels[i],pixels[i+1],pixels[i+2]);
    for (let c = 0; c < 3; c++) {
      for (let i = 0; i < count; i++) channels[c*count+i] = (pixels[i*4+c]/brightest-means[c])/deviations[c];
    }
    const tensor = new ort.Tensor('float32',channels,[1,3,size,size]);
    const results = await session.run({ [session.inputNames[0]]: tensor }, [session.outputNames[0]]);
    const prediction = results[session.outputNames[0]].data;
    let min = Infinity, max = -Infinity;
    for (const value of prediction) {
      min = Math.min(min,value);
      max = Math.max(max,value);
    }
    if (!Number.isFinite(max-min) || max-min < .0001) throw new Error('No distinct subject detected.');
    const mask = new Uint8ClampedArray(count);
    for (let i = 0; i < count; i++) mask[i] = (prediction[i]-min)/(max-min)*255;
    self.postMessage({ mask:mask.buffer }, [mask.buffer]);
  } catch (error) {
    self.postMessage({ error:error.message });
  }
};
