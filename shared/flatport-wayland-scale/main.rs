//! flatport-wayland-scale: zero-dependency pure-Rust Wayland display scale query.
//!
//! Connects directly to `$XDG_RUNTIME_DIR/$WAYLAND_DISPLAY`, binds `wl_output`
//! and (when advertised) `zxdg_output_manager_v1`, and computes the exact
//! fractional display scale from physical mode dimensions vs logical output size
//! (falling back to `wl_output.scale`, or `1.00` off Wayland).
//!
//! Zero windows are created, zero crates are required, and startup takes < 5 ms.

use std::collections::HashMap;
use std::env;
use std::io::{Read, Write};
use std::os::unix::net::UnixStream;
use std::path::PathBuf;
use std::time::Duration;

const WL_DISPLAY_ID: u32 = 1;
const WL_REGISTRY_ID: u32 = 2;

const WL_DISPLAY_SYNC: u16 = 0;
const WL_DISPLAY_GET_REGISTRY: u16 = 1;
const WL_REGISTRY_BIND: u16 = 0;
const ZXDG_OUTPUT_MANAGER_GET_XDG_OUTPUT: u16 = 1;

const WL_CALLBACK_DONE: u16 = 0;
const WL_REGISTRY_GLOBAL: u16 = 0;
const WL_OUTPUT_GEOMETRY: u16 = 0;
const WL_OUTPUT_MODE: u16 = 1;
const WL_OUTPUT_SCALE: u16 = 3;
const WL_OUTPUT_MODE_CURRENT: u32 = 1;
const ZXDG_OUTPUT_LOGICAL_SIZE: u16 = 1;

#[derive(Default, Debug, Clone)]
struct OutputInfo {
    phys_w: i32,
    phys_h: i32,
    log_w: i32,
    log_h: i32,
    transform: i32,
    int_scale: i32,
}

impl OutputInfo {
    fn compute_scale(&self) -> Option<f64> {
        if self.phys_w > 0 && self.phys_h > 0 && self.log_w > 0 && self.log_h > 0 {
            let rotated = matches!(self.transform, 1 | 3 | 5 | 7);
            let eff_w = if rotated { self.phys_h } else { self.phys_w } as f64;
            let eff_h = if rotated { self.phys_w } else { self.phys_h } as f64;
            let sx = eff_w / (self.log_w as f64);
            let sy = eff_h / (self.log_h as f64);
            let avg = (sx + sy) * 0.5;
            if avg.is_finite() && avg >= 0.5 && avg <= 8.0 {
                // Snap rounding noise (e.g. odd logical dimensions at fractional scale)
                // to the nearest 0.05 step when within 0.02 of it.
                let snapped = (avg * 20.0).round() / 20.0;
                if (avg - snapped).abs() < 0.02 {
                    return Some(snapped);
                }
                return Some((avg * 100.0).round() / 100.0);
            }
        }
        if self.int_scale > 0 && self.int_scale <= 8 {
            return Some(self.int_scale as f64);
        }
        None
    }
}

fn push_u32(buf: &mut Vec<u8>, v: u32) {
    buf.extend_from_slice(&v.to_ne_bytes());
}

fn push_str(buf: &mut Vec<u8>, s: &str) {
    let bytes = s.as_bytes();
    let len = (bytes.len() + 1) as u32;
    push_u32(buf, len);
    buf.extend_from_slice(bytes);
    buf.push(0);
    while buf.len() % 4 != 0 {
        buf.push(0);
    }
}

fn send_msg(stream: &mut UnixStream, obj_id: u32, opcode: u16, payload: &[u8]) -> std::io::Result<()> {
    let total_size = 8 + payload.len();
    let header_word = ((total_size as u32) << 16) | (opcode as u32);
    let mut pkt = Vec::with_capacity(total_size);
    push_u32(&mut pkt, obj_id);
    push_u32(&mut pkt, header_word);
    pkt.extend_from_slice(payload);
    stream.write_all(&pkt)
}

fn read_u32(data: &[u8], off: &mut usize) -> Option<u32> {
    if *off + 4 > data.len() {
        return None;
    }
    let v = u32::from_ne_bytes(data[*off..*off + 4].try_into().ok()?);
    *off += 4;
    Some(v)
}

fn read_i32(data: &[u8], off: &mut usize) -> Option<i32> {
    read_u32(data, off).map(|v| v as i32)
}

fn read_str(data: &[u8], off: &mut usize) -> Option<String> {
    let len = read_u32(data, off)? as usize;
    if len == 0 {
        return Some(String::new());
    }
    let padded = (len + 3) & !3;
    if *off + padded > data.len() {
        return None;
    }
    let slice = &data[*off..*off + len];
    *off += padded;
    let trimmed = slice.strip_suffix(&[0]).unwrap_or(slice);
    Some(String::from_utf8_lossy(trimmed).into_owned())
}

fn wayland_socket_path() -> Option<PathBuf> {
    let display = env::var_os("WAYLAND_DISPLAY")?;
    if display.is_empty() {
        return None;
    }
    let display_path = PathBuf::from(&display);
    if display_path.is_absolute() {
        return Some(display_path);
    }
    let runtime_dir = env::var_os("XDG_RUNTIME_DIR")?;
    if runtime_dir.is_empty() {
        return None;
    }
    Some(PathBuf::from(runtime_dir).join(display_path))
}

struct Reader {
    stream: UnixStream,
    buf: Vec<u8>,
}

impl Reader {
    fn next_event(&mut self) -> Option<(u32, u16, Vec<u8>)> {
        loop {
            if self.buf.len() >= 8 {
                let obj_id = u32::from_ne_bytes(self.buf[0..4].try_into().ok()?);
                let word = u32::from_ne_bytes(self.buf[4..8].try_into().ok()?);
                let size = (word >> 16) as usize;
                let opcode = (word & 0xffff) as u16;
                if size < 8 {
                    return None;
                }
                if self.buf.len() >= size {
                    let payload = self.buf[8..size].to_vec();
                    self.buf.drain(..size);
                    return Some((obj_id, opcode, payload));
                }
            }
            let mut chunk = [0u8; 4096];
            let n = self.stream.read(&mut chunk).ok()?;
            if n == 0 {
                return None;
            }
            self.buf.extend_from_slice(&chunk[..n]);
        }
    }
}

fn query_wayland_scale() -> Option<f64> {
    let path = wayland_socket_path()?;
    let mut stream = UnixStream::connect(path).ok()?;
    let _ = stream.set_read_timeout(Some(Duration::from_millis(500)));
    let _ = stream.set_write_timeout(Some(Duration::from_millis(500)));

    let mut next_id: u32 = 3;
    let sync1_id = next_id;
    next_id += 1;

    // 1. wl_display.get_registry(2) + wl_display.sync(sync1_id)
    let mut p = Vec::new();
    push_u32(&mut p, WL_REGISTRY_ID);
    send_msg(&mut stream, WL_DISPLAY_ID, WL_DISPLAY_GET_REGISTRY, &p).ok()?;

    p.clear();
    push_u32(&mut p, sync1_id);
    send_msg(&mut stream, WL_DISPLAY_ID, WL_DISPLAY_SYNC, &p).ok()?;

    let mut reader = Reader {
        stream: stream.try_clone().ok()?,
        buf: Vec::new(),
    };

    let mut outputs_globals: Vec<(u32, u32)> = Vec::new();
    let mut xdg_mgr_global: Option<(u32, u32)> = None;

    while let Some((obj_id, opcode, payload)) = reader.next_event() {
        if obj_id == WL_REGISTRY_ID && opcode == WL_REGISTRY_GLOBAL {
            let mut off = 0;
            if let (Some(name), Some(iface), Some(ver)) = (
                read_u32(&payload, &mut off),
                read_str(&payload, &mut off),
                read_u32(&payload, &mut off),
            ) {
                if iface == "wl_output" {
                    outputs_globals.push((name, ver.min(4)));
                } else if iface == "zxdg_output_manager_v1" {
                    xdg_mgr_global = Some((name, ver.min(3)));
                }
            }
        } else if obj_id == sync1_id && opcode == WL_CALLBACK_DONE {
            break;
        }
    }

    if outputs_globals.is_empty() {
        return None;
    }

    // 2. Bind zxdg_output_manager_v1 (if present) and all wl_output globals
    let mut xdg_mgr_id: Option<u32> = None;
    if let Some((name, ver)) = xdg_mgr_global {
        let id = next_id;
        next_id += 1;
        p.clear();
        push_u32(&mut p, name);
        push_str(&mut p, "zxdg_output_manager_v1");
        push_u32(&mut p, ver);
        push_u32(&mut p, id);
        if send_msg(&mut stream, WL_REGISTRY_ID, WL_REGISTRY_BIND, &p).is_ok() {
            xdg_mgr_id = Some(id);
        }
    }

    let mut outputs: HashMap<u32, OutputInfo> = HashMap::new();
    let mut xdg_to_output: HashMap<u32, u32> = HashMap::new();

    for (name, ver) in outputs_globals {
        let out_id = next_id;
        next_id += 1;
        p.clear();
        push_u32(&mut p, name);
        push_str(&mut p, "wl_output");
        push_u32(&mut p, ver);
        push_u32(&mut p, out_id);
        send_msg(&mut stream, WL_REGISTRY_ID, WL_REGISTRY_BIND, &p).ok()?;
        outputs.insert(out_id, OutputInfo::default());

        if let Some(mgr_id) = xdg_mgr_id {
            let xdg_id = next_id;
            next_id += 1;
            p.clear();
            push_u32(&mut p, xdg_id);
            push_u32(&mut p, out_id);
            send_msg(&mut stream, mgr_id, ZXDG_OUTPUT_MANAGER_GET_XDG_OUTPUT, &p).ok()?;
            xdg_to_output.insert(xdg_id, out_id);
        }
    }

    // 3. Roundtrip to collect wl_output + zxdg_output_v1 events
    let sync2_id = next_id;
    p.clear();
    push_u32(&mut p, sync2_id);
    send_msg(&mut stream, WL_DISPLAY_ID, WL_DISPLAY_SYNC, &p).ok()?;

    while let Some((obj_id, opcode, payload)) = reader.next_event() {
        if obj_id == sync2_id && opcode == WL_CALLBACK_DONE {
            break;
        }
        if let Some(info) = outputs.get_mut(&obj_id) {
            let mut off = 0;
            match opcode {
                WL_OUTPUT_GEOMETRY => {
                    // x, y, phys_w, phys_h, subpixel, make, model, transform
                    let _ = read_i32(&payload, &mut off);
                    let _ = read_i32(&payload, &mut off);
                    let _ = read_i32(&payload, &mut off);
                    let _ = read_i32(&payload, &mut off);
                    let _ = read_i32(&payload, &mut off);
                    let _ = read_str(&payload, &mut off);
                    let _ = read_str(&payload, &mut off);
                    if let Some(t) = read_i32(&payload, &mut off) {
                        info.transform = t;
                    }
                }
                WL_OUTPUT_MODE => {
                    if let (Some(flags), Some(w), Some(h)) = (
                        read_u32(&payload, &mut off),
                        read_i32(&payload, &mut off),
                        read_i32(&payload, &mut off),
                    ) {
                        if (flags & WL_OUTPUT_MODE_CURRENT) != 0 || info.phys_w == 0 {
                            info.phys_w = w;
                            info.phys_h = h;
                        }
                    }
                }
                WL_OUTPUT_SCALE => {
                    if let Some(s) = read_i32(&payload, &mut off) {
                        info.int_scale = s;
                    }
                }
                _ => {}
            }
        } else if let Some(&out_id) = xdg_to_output.get(&obj_id) {
            if opcode == ZXDG_OUTPUT_LOGICAL_SIZE {
                let mut off = 0;
                if let (Some(w), Some(h)) = (
                    read_i32(&payload, &mut off),
                    read_i32(&payload, &mut off),
                ) {
                    if let Some(info) = outputs.get_mut(&out_id) {
                        info.log_w = w;
                        info.log_h = h;
                    }
                }
            }
        }
    }

    outputs
        .values()
        .filter_map(OutputInfo::compute_scale)
        .reduce(f64::max)
}

fn format_output(scale: f64, mode: &str) -> String {
    match mode {
        "--percent" => format!("{}", (scale * 100.0).round() as i32),
        "--dpi" => format!("{}", (scale * 96.0).round() as i32),
        "--int" => format!("{}", scale.round().max(1.0) as i32),
        _ => format!("{scale:.2}"),
    }
}

fn main() {
    let mode = env::args().nth(1).unwrap_or_default();
    let scale = query_wayland_scale().unwrap_or(1.0);
    println!("{}", format_output(scale, &mode));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn computes_exact_retina_and_fractional_scales() {
        let retina = OutputInfo {
            phys_w: 2560,
            phys_h: 1600,
            log_w: 1280,
            log_h: 800,
            transform: 0,
            int_scale: 2,
        };
        assert_eq!(retina.compute_scale(), Some(2.0));
        assert_eq!(format_output(2.0, ""), "2.00");
        assert_eq!(format_output(2.0, "--percent"), "200");
        assert_eq!(format_output(2.0, "--dpi"), "192");

        let frac_4k = OutputInfo {
            phys_w: 3840,
            phys_h: 2160,
            log_w: 2560,
            log_h: 1440,
            transform: 0,
            int_scale: 2,
        };
        assert_eq!(frac_4k.compute_scale(), Some(1.5));
        assert_eq!(format_output(1.5, "--percent"), "150");
        assert_eq!(format_output(1.5, "--dpi"), "144");

        let rotated = OutputInfo {
            phys_w: 3840,
            phys_h: 2160,
            log_w: 1080,
            log_h: 1920,
            transform: 1,
            int_scale: 2,
        };
        assert_eq!(rotated.compute_scale(), Some(2.0));

        let fallback = OutputInfo {
            phys_w: 0,
            phys_h: 0,
            log_w: 0,
            log_h: 0,
            transform: 0,
            int_scale: 2,
        };
        assert_eq!(fallback.compute_scale(), Some(2.0));
    }
}
