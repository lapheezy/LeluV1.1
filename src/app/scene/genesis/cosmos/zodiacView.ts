/** Where the zodiac sits in the cosmos and the camera pose that frames all of it. Kept tiny and free of
 *  three.js / astronomy imports so the panels that navigate to it do not pull the scene into their chunk. */
export const ZODIAC_CENTER = { x: 100, y: 10, z: -90 };
/** Camera pose that frames the whole sky from a phone-portrait screen (tuned against real shots).
 *  Face-on enough (elevation 65°, azimuth 290°, distance 540) that the twelve fixed-15 px sign names
 *  fit on an even ring in the free band between the top readout and the workspace pill, clear of the
 *  star field inside them and of the SPATIAL side tab. The band is sized for the tallest readout
 *  header the Eagle Eye panel can produce (dock bottom up to ~238 px on a 360 wide phone); the look-at
 *  point sits 50 below the centre so the ring centres in that band. */
export const ZODIAC_VIEW = {
  pos: { x: ZODIAC_CENTER.x - 214.45, y: ZODIAC_CENTER.y + 489.41, z: ZODIAC_CENTER.z + 78.05 },
  lookAt: { x: ZODIAC_CENTER.x, y: ZODIAC_CENTER.y - 50, z: ZODIAC_CENTER.z },
};
