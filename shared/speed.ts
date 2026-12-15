export const rates={normal:1,fast:2,'3x':3,'4x':4,'5x':5} as const
export type Speed=keyof typeof rates
export function isSpeed(value:unknown):value is Speed{
  return typeof value==='string'&&Object.hasOwn(rates,value)
}
