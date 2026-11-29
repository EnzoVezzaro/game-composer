// Produces a system-generated QR for cross-checking the local encoder.
// Usage: swift reference-qr.swift <text> <output-tiff>
import Foundation
import CoreImage
import AppKit

let text = CommandLine.arguments[1]
let filter = CIFilter(name: "CIQRCodeGenerator")!
filter.setValue(text.data(using: .utf8), forKey: "inputMessage")
filter.setValue("M", forKey: "inputCorrectionLevel")
let output = filter.outputImage!
let rep = NSCIImageRep(ciImage: output)
let image = NSImage(size: rep.size)
image.addRepresentation(rep)
try! image.tiffRepresentation!.write(to: URL(fileURLWithPath: CommandLine.arguments[2]))
print("wrote \(Int(rep.size.width))x\(Int(rep.size.height))")
