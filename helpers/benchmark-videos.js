// Some snapshot playlists are broad (phones, PC and AI hardware),
// so the benchmarks page only uses videos whose title is about Macs or Apple Silicon.
const macTitlePattern = /\b(mac|macs|macbooks?|imac|macos|apple silicon|m[1-9]( pro| max| ultra)?|logic pro|final cut)\b/i

export function isMacVideo ( video ) {
    return macTitlePattern.test( video?.name ?? '' )
}

const testEvidence = /\b(?:benchmark(?:s|ing)?|test(?:s|ed|ing)?|fps|render(?:s|ing|ed)?)\b/i
const gamePerformanceEvidence = /\bperformance\b/iu
const gameplayEvidence = /\b(?:gameplay|boss fights?|(?:[248]k|\d{3,4}p) performance comparison)\b/iu
const instructionTitle = /\b(?:how to|tutorial|(?:setup|installation) guide|troubleshoot(?:ing)?)\b/i

function testRank ( video ) {
    const instructional = instructionTitle.test( video.name )
    const gamePerformance = gamePerformanceEvidence.test( video.name ) && gameplayEvidence.test( video.name )
    if ( !instructional && ( testEvidence.test( video.name ) || gamePerformance ) ) return 2
    if ( video.timestamps?.some( chapter =>
        testEvidence.test( chapter.fullText ) && !instructionTitle.test( chapter.fullText )
    ) ) return 1
    return !instructional && /\bvs\b/i.test( video.name ) ? 1 : 0
}

// Keep the newest-first order within each group.
export function selectBenchmarkVideos ( videos ) {
    const macVideos = videos.filter( isMacVideo )
        .map( video => ({ video, rank: testRank( video ) }) )
        .sort( ( a, b ) => b.rank - a.rank )
        .map( ({ video }) => video )

    return { macVideos, heroVideo: macVideos[0] ?? videos[0] }
}
