// Package the shared artwork at standard Dock sizes with a transparent margin.
import AppKit

let artwork = NSImage(contentsOfFile: CommandLine.arguments[1])!
let output = URL(fileURLWithPath: CommandLine.arguments[2], isDirectory: true)
for size in [16, 32, 128, 256, 512] {
    for scale in [1, 2] {
        let pixels = size * scale
        let bitmap = NSBitmapImageRep(bitmapDataPlanes:nil, pixelsWide:pixels, pixelsHigh:pixels,
            bitsPerSample:8, samplesPerPixel:4, hasAlpha:true, isPlanar:false, colorSpaceName:.deviceRGB,
            bytesPerRow:0, bitsPerPixel:0)!
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep:bitmap)
        NSGraphicsContext.current?.imageInterpolation = .high
        let inset = (CGFloat(pixels) * 0.10).rounded()
        let canvas = NSRect(x:0, y:0, width:pixels, height:pixels)
        artwork.draw(in:canvas.insetBy(dx:inset, dy:inset))
        NSGraphicsContext.current = nil
        let file = "icon_\(size)x\(size)" + (scale == 2 ? "@2x" : "") + ".png"
        try bitmap.representation(using:.png, properties:[:])!.write(to:output.appendingPathComponent(file))
    }
}
