export const money = (n:number) => n < 100 ? 'Rs '+n+' L' : 'Rs '+(n/100).toFixed(2)+' Cr'
export const setNames:Record<string,string> = {BA:'Batters', AL:'All-rounders',WK:'Wicketkeepers', FA:'Fast Bowlers',SP:'Spinners'}
export function setName(code:string) {
  return (code.startsWith('U')?'Uncapped ':'') + setNames[code.replace(/^U|\d+$/g,'')]
}
