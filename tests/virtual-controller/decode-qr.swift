// Independent QR verification using macOS Vision (no network, no third-party
// package). Usage: swift decode-qr.swift <png-or-tiff-path>
import Foundation
import Vision
import AppKit

let path = CommandLine.arguments[1]
guard let image = NSImage(contentsOfFile: path),
      let cg = image.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
  fatalError("could not load image: \(path)")
}
let request = VNDetectBarcodesRequest()
request.symbologies = [.qr]
try VNImageRequestHandler(cgImage: cg, options: [:]).perform([request])
for observation in request.results ?? [] {
  print("VALUE=\(observation.payloadStringValue ?? "<none>")")
}
