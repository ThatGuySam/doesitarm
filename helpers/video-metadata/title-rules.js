import ambiguousNames from './ambiguous-names.json' with { type: 'json' }

const ambiguous = new Set( ambiguousNames )
export const contextRequired = new Set( [
    'battery', 'comments', 'flow', 'graphic', 'install', 'keep it', 'massive', 'preview', 'studio', 'vanilla'
] )
const chapterPromotion = /\b(?:sponsor(?:ed|ship)?|exclusive offer|affiliate link|coupon code|supported by|brought to you by)\b/iu
const chapterPrefix = /^\s*(?:\d+:)?\d+:\d+\s*[-–—:]?\s*/u

const productContext = new Map( [
    ['blender', /\b(?:3d|blend files?|cycles|render\w*|unreal engine|twinmotion|animat\w*|autocad|using blender|blender (?:on|join forces|\d))\b/iu],
    ['chrome', /\b(?:google chrome|browser|browsing|tabs|productivity|chrome (?:on|for)|firefox|stress test)\b/iu],
    ['dolphin', /\b(?:emulat\w*|gamecube|wii|pcsx2|rpcs3)\b/iu],
    ['crossover', /\bcrossover\s+(?:v?\d|on\b|for\b|preview\b|bottle\b)|\b(?:using|under|with|in|via|by|install)\s+crossover\b|\bcrossover\s*\/\s*wine\b/iu],
    ['instagram', /\b(?:install|run|running|using|use|download)\s+(?:the\s+)?instagram\b|\binstagram\s+(?:app|on (?:an? )?(?:m[1-9]|mac|apple silicon))\b/iu],
    ['illustrator', /\b(?:adobe|autocad|native illustrator)\b/iu],
    ['keep it', /\b(?:keep it (?:app|for mac|on mac)|(?:install|download|review of) keep it|reinvented software)\b/iu],
    ['python', /\b(?:python (?:test|race|environment|for m1|on|with|\d)|install python|run python|in python|faster|data science)\b/iu],
    ['reaper', /\b(?:ableton|bitwig|daw|mixing|music|digital audio|install reaper|reaper test)\b/iu],
    ['redshift', /\b(?:gpu|render\w*|intel|cinema 4d|apple silicon native)\b/iu],
    ['slack', /\b(?:slack (?:app|client|workspace|on mac)|(?:using|install|installing|open) slack)\b/iu],
    ['tomb raider', /(?<!rise of the |shadow of the )\btomb raider\s*\((?:2013|rosetta(?: 2)?)\)/iu],
    ['unity', /\b(?:game engine|unity (?:build|test|v?\d|on)|\bfor unity|gamedev|xcode)\b/iu],
] )

const chapterContext = new Map( [
    ['blender', /\b(?:macbook|benchmark|render\w*|3d)\b/iu],
    ['chrome', /\b(?:browser|developer|productivity)\b/iu],
    ['dolphin', /\b(?:emulat\w*|gamecube|wii)\b/iu],
    ['nightowl', /\bapps\b.*\b(?:on|for) (?:your )?mac\b/iu],
    ['python', /\b(?:develop\w*|cod\w*|programming|data science)\b/iu],
    ['reaper', /\b(?:ableton|bitwig|daw|mixing|music|digital audio)\b/iu],
    ['vanilla', /\bapps\b.*\b(?:on|for) (?:your )?mac\b/iu],
] )

export const directAliases = new Map( [
    ['/app/parallels-desktop', [{ name: 'Parallels' }]],
    ['/app/vs-code', [{ name: 'Visual Studio Code' }, { name: 'VSCode' }]],
    ['/app/nodejs', [{ name: 'Node.js' }, { name: 'Node JS' }]],
    ['/app/final-cut-pro', [{ name: 'FCPX' }, {
        name: 'Final Cut',
        context: /\bfinal cut (?:pro|features?|updates?|plug-?ins?|for (?:mac|ipad))\b/iu
    }]],
    ['/app/logic-pro', [{
        name: 'Logic',
        context: /\b(?:ableton|apple logic|bitwig|cubase|daw|music production|garageband|audio (?:editing|production|tracks?)|mix test|logic (?:pro|x|project|session))\b/iu
    }]],
    ['/app/premiere-pro', [{
        name: 'Premiere',
        context: /\b(?:adobe premiere|premiere pro|video editing|editing (?:in|with) premiere)\b/iu
    }]],
    ['/app/davinci-resolve', [{
        name: 'Resolve',
        context: /\b(?:blackmagic|color (?:grading|correction)|davinci|final cut|video editing|fusion|fairlight|secret resolve version|resolve (?:studio|v?\d+))\b/iu
    }]]
] )

export function isContentChapter ( text ) {
    return !chapterPromotion.test( text )
}

export function isAmbiguousName ( needle, category ) {
    return needle.length <= 2 || ambiguous.has( needle ) || category === 'uncategorized'
}

export function hasChapterContext ( { name, needle }, chapter, title ) {
    return Boolean( chapterContext.get( needle )?.test( title )
        && productSpellings( name ).includes( chapter.replace( chapterPrefix, '' ).trim() ) )
}

function productSpellings ( name ) {
    return [name, name.toUpperCase(), name[0].toUpperCase() + name.slice( 1 ).toLowerCase()]
}

export function hasContextualAppEvidence ( { name, needle }, text, spelling ) {
    return Boolean( productContext.get( needle )?.test( text ) && productSpellings( name ).includes( spelling ) )
}
