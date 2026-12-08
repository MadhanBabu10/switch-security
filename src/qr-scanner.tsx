import { useEffect, useRef, useState } from 'react'
import {
  BrowserQRCodeReader,
  type IScannerControls,
} from '@zxing/browser'

type QrScannerProps = {
  onScan: (token: string) => void
  onClose: () => void
}

export default function QrScanner({
  onScan,
  onClose,
}: QrScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    let detected = false
    let stream: MediaStream | undefined
    let controls: IScannerControls | undefined

    function stopCamera() {
      controls?.stop()
      stream?.getTracks().forEach((track) => track.stop())
    }

    async function startCamera() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error(
            'Camera access is unavailable. Use localhost or an HTTPS connection.'
          )
        }

        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: 'environment' },
          },
        })

        if (cancelled || !videoRef.current) {
          stopCamera()
          return
        }

        const reader = new BrowserQRCodeReader()

        controls = await reader.decodeFromStream(
          stream,
          videoRef.current,
          (result, _error, scannerControls) => {
            if (!result || cancelled || detected) return

            detected = true
            scannerControls.stop()
            stream?.getTracks().forEach((track) => track.stop())

            onScan(result.getText())
          }
        )

        if (cancelled || detected) {
          stopCamera()
        }
      } catch (cameraError) {
        stopCamera()

        if (cancelled) return

        const name = cameraError instanceof Error
          ? cameraError.name
          : ''

        if (name === 'NotAllowedError') {
          setError(
            'Camera permission was denied. Allow camera access in your browser and try again.'
          )
        } else if (name === 'NotFoundError') {
          setError('No camera was found on this device.')
        } else if (name === 'NotReadableError') {
          setError(
            'The camera is unavailable. Close other applications using it and try again.'
          )
        } else {
          setError(
            cameraError instanceof Error
              ? cameraError.message
              : 'Unable to start the camera.'
          )
        }
      }
    }

    void startCamera()

    return () => {
      cancelled = true
      stopCamera()
    }
  }, [onScan])

  return (
    <section className="qr-scanner" aria-labelledby="scanner-title">
      <h3 id="scanner-title">Scan visitor QR</h3>

      <p>Hold the visitor’s QR code in front of the camera.</p>

      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        aria-label="QR scanner camera preview"
        style={{
          width: '100%',
          borderRadius: '8px',
          background: '#111',
        }}
      />

      {error && (
        <p className="message" role="alert">
          {error}
        </p>
      )}

      <button type="button" onClick={onClose}>
        Close scanner
      </button>
    </section>
  )
}