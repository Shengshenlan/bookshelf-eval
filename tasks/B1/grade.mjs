import {pageCheck} from '../../src/pi/accept.mjs';
export async function evaluate({files,proof}) {return {restart:await pageCheck(files,[37,83]),proof};}
