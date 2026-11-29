import ambiguousNames from './ambiguous-names.json' with { type: 'json' }

const ambiguous = new Set( ambiguousNames )
const chapterPromotion = /\b(?:sponsor(?:ed|ship)?|exclusive offer|affiliate link|coupon code|use (?:a |the )?coupon|supported by|brought to you by)\b/iu
const appLabel = /^\s+(?:app(?:lication)?|client|launcher)\b/iu
const appInstall = /\b(?:(?:re|un)?install(?:ing)?|download(?:ing)?|launch(?:ing)?)\s+(?:the\s+)?$/iu
const appInstallTarget = /^\s*(?:$|[.!?]|\s+(?:on|for)\s+(?:an?\s+)?(?:mac(?:book|os)?\b|apple silicon\b|m[1-9]\b))/iu
const gameTest = /^\s+gameplay\b/iu
const chapterPrefix = /^\s*(?:\d+:)?\d+:\d+\s*[-–—:]?\s*/u

const productContext = new Map( [
    ['alfred', /\b(?:spotlight|alfred (?:app|workflows?))\b/iu],
    ['anaconda', /\b(?:conda|pycharm|python|jupyter)\b/iu],
    ['bastion', /\bbastion\s+(?:[-–—]\s*)?(?:m[1-9]\b|gameplay\b|benchmark\b|on (?:mac|apple silicon))/iu],
    ['battery health', /\b(?:fiplab|battery health [23])\b/iu],
    ['blender', /\b(?:3d|blend files?|cycles|render\w*|unreal engine|twinmotion|animat\w*|autocad|using blender|blender (?:on|join forces|\d))\b/iu],
    ['boot camp assistant', /\b(?:dual[- ]boot|windows (?:install\w*|partition)|install\w* windows)\b/iu],
    ['camera settings', /\blogitech camera settings\b/iu],
    ['chrome', /\b(?:google chrome|browser|browsing|tabs|productivity|chrome (?:on|for)|firefox|stress test)\b/iu],
    ['dolphin', /\b(?:emulat\w*|gamecube|wii|pcsx2|rpcs3)\b/iu],
    ['facetime', /\b(?:imessage\s*(?:&|and|\+)\s*facetime|facetime\s*(?:&|and|\+)\s*imessage|(?:make|making) facetime calls)\b/iu],
    ['flutter', /\b(?:dart|developer\w*|react native|nativescript|xamarin|flutter (?:development|install\w*|build|android)|install(?:ing)? flutter)\b/iu],
    ['heroic', /\b(?:heroic games launcher|(?:crossover|whisky|gptk)\s*(?:\d+(?:\.\d+)*\s*)?(?:\+|&|and|with)\s*heroic)\b/iu],
    ['houdini', /\b(?:sidefx|houdini\s+\d+(?:\.\d+)?|vellum|sparse pyro)\b/iu],
    ['instagram', /\b(?:install|run|running|using|use|download)\s+(?:the\s+)?instagram\b|\binstagram\s+(?:app|on (?:an? )?(?:m[1-9]|mac|apple silicon))\b/iu],
    ['illustrator', /\b(?:adobe|autocad|native illustrator)\b/iu],
    ['keep it', /\b(?:keep it (?:app|for mac|on mac)|(?:install|download|review of) keep it|reinvented software)\b/iu],
    ['postman', /\b(?:api|http|rest)\b/iu],
    ['python', /\b(?:python (?:test|race|environment|for m1|on|with|\d)|install python|run python|in python|faster|data science)\b/iu],
    ['reaper', /\b(?:ableton|bitwig|daw|mixing|music|digital audio|install reaper|reaper test)\b/iu],
    ['red alert', /\b(?:openra|command\s*(?:&|and)\s*conquer)\b/iu],
    ['redshift', /\b(?:gpu|render\w*|intel|cinema 4d|apple silicon native)\b/iu],
    ['slack', /\b(?:slack (?:app|client|workspace|on mac)|(?:using|install|installing|open) slack)\b/iu],
    ['spotify', /\bspotify (?:on|for) (?:an? )?(?:mac(?:book|os)?\b|apple silicon\b|m[1-9]\b)/iu],
    ['steam', /\(steam\)|\b(?:on|with|via|install(?:ing)?) steam\b|\bsteam\s+(?:games?\b|client\b|arm\w*\b|gets\b|on\b|for\b|[-–—]\s*crossover\b)/iu],
    ['time machine', /\btime machine backups?\b|\b(?:back ?up|backing up|restore|restoring) (?:from|with|using) time machine\b/iu],
    ['tomb raider', /(?<!\b(?:rise|shadow)\s+of\s+the\s+)\btomb raider\s*\((?:2013|rosetta(?: 2)?)\)/iu],
    ['universal control', /\b(?:presonus|studio live|studiolive)\b/iu],
    ['unity', /\b(?:game engine|unity (?:build|test|v?\d|on)|\bfor unity|gamedev|xcode)\b/iu],
] )

const chapterContext = new Map( [
    ['alfred', /\b(?:spotlight|mac apps)\b/iu],
    ['blender', /\b(?:macbook|benchmark|render\w*|3d)\b/iu],
    ['celeste', /\b(?:games?|gaming)\b/iu],
    ['chrome', /\b(?:browser|developer|productivity)\b/iu],
    ['dolphin', /\b(?:emulat\w*|gamecube|wii)\b/iu],
    ['flutter', /\b(?:developers?|development|programming)\b/iu],
    ['python', /\b(?:develop\w*|cod\w*|programming|data science)\b/iu],
    ['reaper', /\b(?:ableton|bitwig|daw|mixing|music|digital audio)\b/iu],
    ['soma', /\b(?:games?|gaming)\b/iu],
    ['vanilla', /\bapps\b.*\b(?:on|for) (?:your )?mac\b/iu],
] )

export const contextRuleNames = new Set( [...productContext.keys(), ...chapterContext.keys()] )

export const directAliases = new Map( [
    ['/app/crossover', [{ name: 'Crossover' }]],
    ['/app/runescape', [{ name: 'RuneScape 3' }]],
    ['/game/world-of-warcraft', [{ name: 'World of Warcraft: Shadowlands' }]],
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

export function isAmbiguousName ( needle ) {
    return needle.length <= 2 || ambiguous.has( needle )
}

export function hasChapterContext ( { name, needle }, chapter, title ) {
    return Boolean( chapterContext.get( needle )?.test( title )
        && productSpellings( name ).includes( chapter.replace( chapterPrefix, '' ).trim() ) )
}

function productSpellings ( name ) {
    return [name, name.toUpperCase(), name[0].toUpperCase() + name.slice( 1 ).toLowerCase()]
}

export function hasContextualAppEvidence ( { name, needle }, text, { spelling, start, end }, game ) {
    if ( !productSpellings( name ).includes( spelling ) ) return false
    if ( productContext.get( needle )?.test( text ) ) return true

    const after = text.slice( end )
    if ( appLabel.test( after ) || (game && gameTest.test( after )) ) return true
    return needle.length > 2 && appInstall.test( text.slice( 0, start ) ) && appInstallTarget.test( after )
}
