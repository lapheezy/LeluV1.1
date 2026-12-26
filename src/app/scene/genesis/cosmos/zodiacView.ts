/** Where the zodiac sits in the cosmos and the camera pose that frames all of it. Kept tiny and free of
 *  three.js / astronomy imports so the panels that navigate to it do not pull the scene into their chunk. */
export const ZODIAC_CENTER = { x: 100, y: 10, z: -90 };
/** Camera pose that frames the whole sky from a phone-portrait screen (tuned against real shots). */
export const ZODIAC_VIEW = {
  pos: { x: ZODIAC_CENTER.x, y: ZODIAC_CENTER.y + 179, z: ZODIAC_CENTER.z + 337 },
  lookAt: { x: ZODIAC_CENTER.x, y: ZODIAC_CENTER.y - 8, z: ZODIAC_CENTER.z },
};
