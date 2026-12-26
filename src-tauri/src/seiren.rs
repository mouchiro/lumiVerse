//! Razer Seiren V3 Chroma (1532:056F), which OpenRGB does not know: ten LEDs driven over a HID feature report.
//! Packet layout from the hardware-tested OpenRazer work by biotechnicallc (GPL-2.0),
//! https://github.com/openrazer/openrazer/pull/2777, reimplemented here from the protocol.

use crate::lights::Rgb;

pub const LEDS: usize = 10;
const TRANSACTION: u8 = 0x52;
const EFFECT: u8 = 0x02;
const FRAME: u8 = 0x03;

/// Report ID, then the usual Razer report cut to fit, with its XOR checksum in the last byte.
fn packet(data_size: u8, command: u8, arguments: &[u8]) -> [u8; 64] {
    let mut out = [0u8; 64];
    out[0] = 0x07;
    out[2] = TRANSACTION;
    out[6] = data_size;
    out[7] = 0x0F;
    out[8] = command;
    out[9..9 + arguments.len()].copy_from_slice(arguments);
    out[63] = out[1..63].iter().fold(0, |sum, byte| sum ^ byte);
    out
}

fn frame_packet(colors: &[Rgb]) -> [u8; 64] {
    // Row 0, first LED, last LED, then the colors.
    let mut arguments = [0u8; 5 + LEDS * 3];
    arguments[4] = LEDS as u8 - 1;
    for (slot, color) in arguments[5..].chunks_exact_mut(3).zip(colors) {
        slot.copy_from_slice(color);
    }
    packet(0x22, FRAME, &arguments)
}

/// Tells the microphone to display the frame it was just sent.
fn show_packet() -> [u8; 64] {
    packet(0x0C, EFFECT, &[0, 0, 0x08])
}

/// The color cycle the microphone ships with, restored when the app lets go. Not written to its memory.
fn spectrum_packet() -> [u8; 64] {
    packet(0x06, EFFECT, &[0, 0, 0x03])
}

#[cfg(windows)]
mod usb {
    use super::*;
    use hidapi::{DeviceInfo, HidApi, HidDevice};
    use std::io;

    fn matches(info: &DeviceInfo) -> bool {
        info.vendor_id() == 0x1532 && info.product_id() == 0x056F
    }

    pub fn present() -> bool {
        HidApi::new().is_ok_and(|api| api.device_list().any(matches))
    }

    pub struct Mic(HidDevice);

    impl Mic {
        /// The microphone exposes several HID interfaces; only the lighting one takes these reports.
        /// The custom frame mode is selected here, once: repeating it between frames restarts it.
        pub fn open(colors: &[Rgb]) -> io::Result<Mic> {
            let api = HidApi::new().map_err(io::Error::other)?;
            let mut problem = "Razer Seiren V3 Chroma not found".to_string();
            for info in api.device_list().filter(|d| matches(d)) {
                let started = info.open_device(&api).map_err(io::Error::other).and_then(|device| {
                    let mic = Mic(device);
                    mic.write(&frame_packet(colors))?;
                    mic.write(&show_packet())?;
                    Ok(mic)
                });
                match started {
                    Ok(mic) => return Ok(mic),
                    Err(e) => problem = e.to_string(),
                }
            }
            Err(io::Error::other(problem))
        }

        fn write(&self, report: &[u8; 64]) -> io::Result<()> {
            self.0.send_feature_report(report).map_err(io::Error::other)?;
            // The microphone drops or garbles a report that follows another too closely.
            std::thread::sleep(std::time::Duration::from_millis(2));
            Ok(())
        }

        pub fn light(&self, colors: &[Rgb]) -> io::Result<()> {
            self.write(&frame_packet(colors))
        }

        pub fn release(&self) -> io::Result<()> {
            self.write(&spectrum_packet())
        }
    }
}

#[cfg(not(windows))]
mod usb {
    use super::*;
    use std::io;

    pub fn present() -> bool {
        false
    }

    pub struct Mic;

    impl Mic {
        pub fn open(colors: &[Rgb]) -> io::Result<Mic> {
            let _ = (frame_packet(colors), show_packet());
            Err(io::Error::other("Razer Seiren V3 Chroma is only supported on Windows"))
        }
        pub fn light(&self, colors: &[Rgb]) -> io::Result<()> {
            let _ = colors;
            Ok(())
        }
        pub fn release(&self) -> io::Result<()> {
            let _ = spectrum_packet();
            Ok(())
        }
    }
}

pub use usb::{present, Mic};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn frame_matches_the_captured_layout() {
        let colors: Vec<Rgb> = (0..LEDS as u8).map(|i| [i, 100 + i, 200 + i]).collect();
        let packet = frame_packet(&colors);
        assert_eq!(&packet[..14], &[0x07, 0, 0x52, 0, 0, 0, 0x22, 0x0F, 0x03, 0, 0, 0, 0, 9]);
        assert_eq!(&packet[14..17], &[0, 100, 200]);
        assert_eq!(&packet[41..44], &[9, 109, 209]);
        assert!(packet[44..63].iter().all(|b| *b == 0));
        assert_eq!(packet[1..].iter().fold(0, |sum, b| sum ^ b), 0);
    }

    #[test]
    fn effects_are_addressed_to_the_lighting_class() {
        assert_eq!(&show_packet()[6..12], &[0x0C, 0x0F, 0x02, 0, 0, 0x08]);
        assert_eq!(&spectrum_packet()[6..12], &[0x06, 0x0F, 0x02, 0, 0, 0x03]);
    }
}
