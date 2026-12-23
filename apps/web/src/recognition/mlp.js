// Execute le petit reseau de lettres : centrage, deux couches cachees, softmax.
//
// Trois multiplications de matrices ne justifient pas un moteur : onnxruntime
// ajoutait 13,5 Mo a telecharger. Les poids viennent du modele ONNX
// (ml/export_web_weights.py) et l'equivalence est verifiee des deux cotes, par
// tests/test_web_weights.py et tests/recognition.test.mjs.

export function createMlp(buffer, layers) {
  const values = new Float32Array(buffer);
  let cursor = 0;
  const take = (size) => values.subarray(cursor, cursor += size);
  const offset = take(layers[0]);
  const scale = take(layers[0]);
  const steps = [];
  for (let i = 1; i < layers.length; i += 1) steps.push({ weights: take(layers[i - 1] * layers[i]), biases: take(layers[i]) });
  if (cursor !== values.length) throw new Error("Poids du modele incomplets ou d'une autre version");

  return (features) => {
    let input = Float64Array.from(features, (value, i) => (value - offset[i]) * scale[i]);
    steps.forEach(({ weights, biases }, step) => {
      const output = Float64Array.from(biases);
      const width = biases.length;
      for (let i = 0; i < input.length; i += 1) {
        const value = input[i];
        // Apres un ReLU, pres de la moitie des entrees sont nulles.
        if (value !== 0) for (let j = 0, k = i * width; j < width; j += 1, k += 1) output[j] += value * weights[k];
      }
      if (step < steps.length - 1) for (let j = 0; j < width; j += 1) output[j] = Math.max(0, output[j]);
      input = output;
    });
    const top = Math.max(...input);
    const exponents = input.map((value) => Math.exp(value - top));
    const total = exponents.reduce((sum, value) => sum + value, 0);
    return Float32Array.from(exponents, (value) => value / total);
  };
}
