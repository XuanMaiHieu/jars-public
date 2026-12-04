/** Public allocation surface; implementation is split by read/write responsibility. */
export {
  applyAllocation,
  seedJars,
  transferBetweenJars,
} from "./allocation-entries";
export { previewAllocation } from "./allocation-preview";
