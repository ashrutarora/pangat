import { arrangeBest } from './plan.js';
onmessage = ({ data }) => postMessage([...arrangeBest(data.plan, data.seed).seats]);
