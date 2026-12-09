/** Original rainy-window drawing minigame: normalized strokes, replayable offline. */
export type RainPoint = Readonly<{ x: number; y: number }>;
export type RainStroke = Readonly<{ points: readonly RainPoint[] }>;
export type RainDrawing = Readonly<{ strokes: readonly RainStroke[]; updatedAt: number }>;
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
export function addRainStroke(drawing: RainDrawing, points: readonly RainPoint[], at: number): RainDrawing {
 if (!Number.isFinite(at) || at < 0) throw new Error('Invalid timestamp');
 if (points.length < 2 || points.length > 500) throw new Error('Stroke must contain 2-500 points');
 if (drawing.strokes.length >= 100) throw new Error('Drawing is full');
 if (points.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y))) throw new Error('Invalid point');
 const stroke: RainStroke={points:points.map(p=>({x:clamp(p.x),y:clamp(p.y)}))};
 return {strokes:[...drawing.strokes,stroke],updatedAt:at};
}
export function undoRainStroke(drawing: RainDrawing, at: number): RainDrawing {
 if (!Number.isFinite(at)||at<0) throw new Error('Invalid timestamp');
 return {strokes:drawing.strokes.slice(0,-1),updatedAt:at};
}
export function clearRainDrawing(at: number): RainDrawing {
 if (!Number.isFinite(at)||at<0) throw new Error('Invalid timestamp');
 return {strokes:[],updatedAt:at};
}
export function rainDrawingSummary(drawing: RainDrawing): Readonly<{strokes:number;points:number;empty:boolean}> {
 const strokes=drawing.strokes.length;
 return {strokes,points:drawing.strokes.reduce((n,s)=>n+s.points.length,0),empty:strokes===0};
}
