import {Platform,type ImageStyle} from 'react-native';

/** Keep intentionally low-resolution painted pixels crisp in web scenes. */
export const pixelRendering:ImageStyle|undefined=Platform.OS==='web'?{imageRendering:'pixelated'} as ImageStyle:undefined;
