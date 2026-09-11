const transferableSet = new Set(['ArrayBuffer',
    'MessagePort',
    'ReadableStream',
    'WritableStream',
    'TransformStream',
    'WebTransportReceiveStream',
    'WebTransportSendStream',
    'AudioData',
    'ImageBitmap',
    'VideoFrame',
    'OffscreenCanvas',
    'RTCDataChannel',
    'MediaSourceHandle',
    'MIDIAccess',
    'MediaStreamTrack',
    'FileHandle'])
export function transferableBFS(args:any[]):Transferable[] {
    const queue = [], transferable = [];
    queue.push(args)
    while (queue.length) {
        const value:any = queue.shift()
        if (typeof value == 'object') {
            if (!value) {
                continue
            }
            let constructor = value.constructor.name
            if (transferableSet.has(constructor)) {
                transferable.push(value)
                continue
            }
            let iterator = Object.values(value)
            if (iterator.length)
                queue.push(...iterator)
        }
    }
        return transferable
}