// 画面に出る言葉はここに集める（点検しやすいように）。

// ---- 台（飾る・片づける） ----
export const PUT='いまの自分の姿を飾る'
export const TAKE_DOWN='飾るのをやめる'
export const CANNOT_PUT='アバターの骨を読めないので飾れません'
export const of=(name:string)=>name?`${name} さんの姿`:'飾られている姿'
export const waiting=(name:string)=>`${name||'飾った人'} さんが別のアバターに着替えたので、この画面には出せません`
/** 飾った人が部屋にいないとき（片づけは誰でもできる） */
export const awayShown=(name:string)=>`${name||'飾った人'} さんの姿（退室中）／片づける`
export const awayHidden=(name:string)=>`${name||'飾った人'} さんが退室中のため、この画面には出せません／片づける`

// ---- 手前の踏み台（変わる・戻る） ----
export const WEAR='この姿になる'
export const UNWEAR='もとの姿に戻る'
export const CANNOT_WEAR='アバターの骨を読めないので変われません／もとの姿に戻る'
export const EMPTY_STEP='まだ何も飾られていません'
export const AWAY_STEP='飾った人が退室中のため、この画面では変われません'
export const LOCKED_STEP='飾った人だけが変われます'

// ---- 錠前（飾った人だけ） ----
export const ALLOW='みんなも変われるようにする'
export const DISALLOW='変われるのを自分だけにする'

export const HINT_TITLE='変身中'
export const LEAVE='もとの姿に戻る'
