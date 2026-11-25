// Partial split door of assessment-runner/kit (AB#3656, finish foundation/ui + candidate-features/practice): only textToSpeech and
// getAvailableVoices, from the leaf that defines them (../audioUtils). Named exports on purpose so TextToSpeechPlayer does not import the whole file's API.
export { textToSpeech, getAvailableVoices } from '../audioUtils';
