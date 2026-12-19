import { buildScene, type Request, type BatchPayload } from "./assemble.ts";
// No map, credentials or game state crosses this boundary. Transfer ownership
// of the render buffers rather than serialising a Three scene graph.
self.onmessage = (e: MessageEvent<Request>) => {
  const { geometry, grounds, anchor } = buildScene(e.data);
  const data: BatchPayload = {
    anchor,
    position: geometry.getAttribute("position").array as Float32Array,
    color: geometry.getAttribute("color").array as Float32Array,
    uv: geometry.getAttribute("uv").array as Float32Array,
    grounds,
  };
  const buffers = [
    data.position.buffer,
    data.color.buffer,
    data.uv.buffer,
    ...grounds.map((p) => p.colour.buffer),
  ];
  self.postMessage(data, { transfer: buffers });
};
