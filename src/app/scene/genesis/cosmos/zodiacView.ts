/** Where the zodiac sits in the cosmos and the camera pose that frames all of it. Kept tiny and free of
 *  three.js / astronomy imports so the panels that navigate to it do not pull the scene into their chunk. */
export const ZODIAC_CENTER = { x: 100, y: 10, z: -90 };
/** Camera pose that frames the whole sky from a phone-portrait screen (tuned against real shots).
 *  Face-on enough (elevation 70°, azimuth 295°, distance 500) that the twelve fixed-15 px sign names
 *  fit on an even ring in the free band between the top readout and the workspace pill, clear of the
 *  star field inside them and of the SPATIAL side tab; the look-at point sits 100 below the centre so
 *  the ring centres in that band. */
export const ZODIAC_VIEW = {
  pos: { x: ZODIAC_CENTER.x - 154.99, y: ZODIAC_CENTER.y + 469.85, z: ZODIAC_CENTER.z + 72.27 },
  lookAt: { x: ZODIAC_CENTER.x + 3.5, y: ZODIAC_CENTER.y - 100, z: ZODIAC_CENTER.z },
};
