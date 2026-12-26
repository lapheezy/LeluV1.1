/** Where the zodiac sits in the cosmos and the camera pose that frames all of it. Kept tiny and free of
 *  three.js / astronomy imports so the panels that navigate to it do not pull the scene into their chunk. */
export const ZODIAC_CENTER = { x: 100, y: 10, z: -90 };
/** Camera pose that frames the whole sky from a phone-portrait screen (tuned against real shots).
 *  The look-at point sits low so the ring lands in the free band between the top readout and the
 *  bottom chat bar, leaving room for the sign names around it. */
export const ZODIAC_VIEW = {
  pos: { x: ZODIAC_CENTER.x, y: ZODIAC_CENTER.y + 179, z: ZODIAC_CENTER.z + 337 },
  lookAt: { x: ZODIAC_CENTER.x, y: ZODIAC_CENTER.y - 40, z: ZODIAC_CENTER.z },
};
