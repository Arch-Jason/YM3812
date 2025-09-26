import * as fs from "fs";
import { patch_data } from "./patch_data";

const YM3812_NUM_CHANNELS = 9;

const FRQ_SCALE = [
  0x0ad, 0x0b7, 0x0c2, 0x0cd, 0x0d9, 0x0e6, 0x0f4, 0x102, 0x112, 0x122, 0x133,
  0x145, 0x159, 0x16d, 0x183, 0x19a, 0x1b2, 0x1cc, 0x1e8, 0x205, 0x224, 0x244,
  0x267, 0x28b, 0x2b2, 0x2db, 0x306, 0x334, 0x365, 0x399, 0x3cf,
];

let reg: number[] = new Array(255).fill(0);

const PATCH_GEN_SETTINGS = 10;
const PATCH_OP_SETTINGS = 17;
const OP_NUM = 2;
const PATCH_SIZE = PATCH_GEN_SETTINGS + PATCH_OP_SETTINGS * OP_NUM;

interface Channel {
  patch_id: number;
  midi_note: number;
  note_state: boolean;
  state_change_timestamp: number;
  velocity: number
}

let channels: Channel[] = Array.from({ length: YM3812_NUM_CHANNELS }, () => ({
  patch_id: -1,
  midi_note: -1,
  note_state: false,
  state_change_timestamp: Date.now(),
  velocity: 127
}));

// Instrument Level / Virtual
const PATCH_PROC_CONF = 0; // Specifies the processor and desired processor configuration
const PATCH_PEG_INIT_LEVEL = 2; // Initial pitch shift before attack begins (Virtual setting - none of the YM chips have this by default)
const PATCH_PEG_ATTACK = 3; // Pitch Envelope Attack (Virtual setting - none of the YM chips have this by default)
const PATCH_PEG_RELEASE = 4; // Pitch Envelope Release (Virtual setting - none of the YM chips have this by default)
const PATCH_PEG_REL_LEVEL = 5; // Final Release Level (Virtual setting - none of the YM chips have this by default)

// Channel Level
const PATCH_FEEDBACK = 6;
const PATCH_ALGORITHM = 7;
const PATCH_TREMOLO_SENS = 8;
const PATCH_VIBRATO_SENS = 9;

// Operator Level
const PATCH_WAVEFORM = 10;
const PATCH_LEVEL = 11;
const PATCH_LEVEL_SCALING = 12;
const PATCH_ENV_SCALING = 13;
const PATCH_PERCUSSIVE_ENV = 14;
const PATCH_ATTACK = 15;
const PATCH_DECAY = 16;
const PATCH_SUSTAIN_LEVEL = 17;
const PATCH_SUSTAIN_DECAY = 18;
const PATCH_RELEASE_RATE = 19;
const PATCH_TREMOLO = 20;
const PATCH_VIBRATO = 21;
const PATCH_FREQUENCY_MULT = 22;
const PATCH_DETUNE_FINE = 23;
const PATCH_DETUNE_GROSS = 24;
const PATCH_SSGENV_ENABLE = 25;
const PATCH_SSGENV_WAVEFORM = 26;

// Percussion
export const DRUM_CHANNEL = 10;
export const FIRST_DRUM_NOTE = 35;
export const NUM_DRUMS = 47;
export const NUM_MELODIC = 128;

// operator register map. op_map[ch][op], op=0 -> modulator, op=1 -> carrier
let op_map = [
  [0x00, 0x03], // ch1
  [0x01, 0x04], // ch2
  [0x02, 0x05], // ch3
  [0x08, 0x0b], // ch4
  [0x09, 0x0c], // ch5
  [0x0a, 0x0d], // ch6
  [0x10, 0x13], // ch7
  [0x11, 0x14], // ch8
  [0x12, 0x15], // ch9
];

function set_bits(addr: number, mask: number, offset: number, new_val: number) {
  reg[addr] =
    ((reg[addr] || 0) & ~(mask << offset)) | ((new_val & mask) << offset);
  return reg[addr];
}

import { SerialPort } from "serialport";

const port = new SerialPort({
  path: "/dev/ttyACM0",   // 串口设备名，根据实际修改
  baudRate: 115200,       // 波特率要和 STM32 一致
});

function send_data(addr: number, val: number) {
  const uaddr = addr & 0xff;
  const uval = val & 0xff;
  const buf = Buffer.from([uaddr, uval]); // 两个字节
  port.write(buf, (err) => {
    if (err) {
      console.error("Error on write:", err.message);
    } else {
      // console.log("Sent bytes:", buf);
    }
  });
}

// const filePath = "/home/jason/Documents/dosbox/commands.txt";
// function send_data(addr: number, val: number) {
//   const uaddr = addr & 0xff;
//   const uval = val & 0xff;
//   const line = `${uaddr.toString(16)} ${uval.toString(16)}\r\n`;
//   fs.appendFileSync(filePath, line);
//   console.log("Send:", line.trim());
// }

// import * as net from "net";

// const PORT = 12345; // 任意端口
// let client: net.Socket | null = null;

// // 建立 TCP server
// const server = net.createServer((socket) => {
//   console.log("DOS client connected!");
//   client = socket;

//   socket.on("end", () => {
//     console.log("DOS client disconnected.");
//     client = null;
//   });
// });

// server.listen(PORT, "0.0.0.0", () => {
//   console.log(`Server listening on port ${PORT}`);
// });

// // 发送数据函数
// function send_data(addr: number, val: number) {
//   const uaddr = addr & 0xff;
//   const uval = val & 0xff;
//   const line = `${uaddr.toString(16)} ${uval.toString(16)}\r\n`;

//   if (client) {
//     client.write(line);
//     console.log("Send:", line.trim());
//   } else {
//     console.log("No DOS client connected, dropped:", line.trim());
//   }
// }

const YM3812 = {
  reg_ch_keyon: (ch: number, val: number) =>
    send_data(0xb0 + ch, set_bits(0xb0 + ch, 0b1, 5, val)),
  reg_frq_block: (ch: number, val: number) =>
    send_data(0xb0 + ch, set_bits(0xb0 + ch, 0b00000111, 2, val)), // Set Frequency Block / Octave offset (0-7)
  reg_frq_fnum: (ch: number, val: number) => {
    send_data(0xa0 + ch, set_bits(0xa0 + ch, 0b11111111, 0, val & 0xff)); //   Lower 8 bits of left channel's frequency number
    send_data(0xb0 + ch, set_bits(0xb0 + ch, 0b00000011, 0, val >> 8)); //   Upper 2 bits of left channel's frequency number
  },
  ch_send_patch: (ch: number, patch_id: number) => {
    send_data(
      0xc0 + ch,
      ((patch_data[patch_id][PATCH_FEEDBACK] >> 4) << 1) |
      (patch_data[patch_id][PATCH_ALGORITHM] >> 6)
    );
    for (let op = 0; op < 2; op++) {
      const mem_offset = op_map[ch][op];
      const patch_offset = PATCH_OP_SETTINGS * op;
      let op_level: number;

      if ((patch_data[patch_id][PATCH_ALGORITHM] == 0) && (op == 0)) {
        op_level = patch_data[patch_id][patch_offset + PATCH_LEVEL] >> 1;
      } else {
        op_level = 63 - ((127 - patch_data[patch_id][patch_offset + PATCH_LEVEL]) * channels[ch].velocity) >> 8;
      }

      send_data(
        0x20 + mem_offset,
        ((patch_data[patch_id][patch_offset + PATCH_TREMOLO] >> 6) << 7) | // Compose Tremolo, vibrato, percussive envelope
        ((patch_data[patch_id][patch_offset + PATCH_VIBRATO] >> 6) << 6) | // envelope scaling flags along with frequency
        ((patch_data[patch_id][patch_offset + PATCH_PERCUSSIVE_ENV] >> 6) <<
          5) | // multiple into a single 8-bit register value
        ((patch_data[patch_id][patch_offset + PATCH_ENV_SCALING] >> 6) << 4) | // and send to the YM3812
        ((patch_data[patch_id][patch_offset + PATCH_FREQUENCY_MULT] >> 3) <<
          0)
      );

      send_data(
        0x40 + mem_offset,
        ((patch_data[patch_id][patch_offset + PATCH_LEVEL_SCALING] >> 5) << 6) |
        op_level
      );
      send_data(
        0x60 + mem_offset,
        ((patch_data[patch_id][patch_offset + PATCH_ATTACK] >> 3) << 4) | // Compose attack and decay settings into a single
        ((patch_data[patch_id][patch_offset + PATCH_DECAY] >> 3) << 0)
      ); // 8-bit register and send to YM3812
      send_data(
        0x80 + mem_offset,
        (0xf -
          ((patch_data[patch_id][patch_offset + PATCH_SUSTAIN_LEVEL] >> 3) <<
            4)) | // Compose sustain level (inverted) and release rate settings into a single
        ((patch_data[patch_id][patch_offset + PATCH_RELEASE_RATE] >> 3) << 0)
      ); // 8-bit register and send to YM3812
      send_data(
        0xe0 + mem_offset,
        (patch_data[patch_id][patch_offset + PATCH_WAVEFORM] >> 5) << 0
      ); // Send waveform register to YM3812
    }
  },

  ch_play_note: (ch: number, midi_note: number) => {
    YM3812.reg_ch_keyon(ch, 0);
    YM3812.ch_send_patch(ch, channels[ch].patch_id);
    if (midi_note < 19) {
      YM3812.reg_frq_block(ch, 0);
      YM3812.reg_frq_fnum(ch, FRQ_SCALE[midi_note]);
    } else {
      YM3812.reg_frq_block(ch, (midi_note - 19) / 12);
      YM3812.reg_frq_fnum(ch, FRQ_SCALE[((midi_note - 19) % 12) + 19]);
    }
    YM3812.reg_ch_keyon(ch, 1);
  },
  get_next_ch: () => {
    let on_ch = 0xff;
    let off_ch = 0xff;
    let oldest_on_time = Date.now();
    let oldest_off_time = Date.now();

    for (let ch = 0; ch < YM3812_NUM_CHANNELS; ch++) {
      // Loop through all of the channels
      if (channels[ch].note_state) {
        // If the note is turned on...
        if (channels[ch].state_change_timestamp < oldest_on_time) {
          // Is this the longest running note?
          oldest_on_time = channels[ch].state_change_timestamp; // save the current time
          on_ch = ch; // save this as our longest running channel
        }
      } else {
        // If the note is turned off...
        if (channels[ch].state_change_timestamp < oldest_off_time) {
          // Is this the longest turned off note?
          oldest_off_time = channels[ch].state_change_timestamp; // save the current time
          off_ch = ch; // save this as our longest off channel
        }
      }
    }

    if (off_ch < 0xff) {
      // If it isn't FF, then we changed... so at least one channel is currently off.
      return off_ch; // Return the channel that has been off the longest
    }
    return on_ch; // Return the channel that has been ON the longest
  },
  patch_note_on: (patch_id: number, midi_note: number, velocity: number) => {
    let ch: number | undefined;

    // 先找是否已经有 channel 播放这个音符
    for (let i = 0; i < YM3812_NUM_CHANNELS; i++) {
      if (channels[i].note_state && channels[i].midi_note === midi_note) {
        ch = i;
        break;
      }
    }

    // 如果没有找到，就用 get_next_ch 分配一个新 channel
    if (ch === undefined) {
      ch = YM3812.get_next_ch();
    }

    channels[ch].patch_id = patch_id;
    channels[ch].midi_note = midi_note;
    channels[ch].note_state = true;
    channels[ch].state_change_timestamp = Date.now();
    channels[ch].velocity = velocity;
    YM3812.ch_play_note(ch, midi_note);
  },
  patch_note_off: (drumChannel: number, patch_id: number, midi_note: number) => {
    if (drumChannel != null) {
      channels[drumChannel].state_change_timestamp = Date.now(); // Save the time that the state changed
      channels[drumChannel].note_state = false; // Indicate that the note is currently off
      YM3812.reg_ch_keyon(drumChannel, 0); // Turn off any channels associated with the midiNote
      return;
    }

    for (let ch = 0; ch < YM3812_NUM_CHANNELS; ch++) {
      if (
        channels[ch].patch_id == patch_id &&
        channels[ch].midi_note == midi_note
      ) {
        channels[ch].state_change_timestamp = Date.now(); // Save the time that the state changed
        channels[ch].note_state = false; // Indicate that the note is currently off
        YM3812.reg_ch_keyon(ch, 0); // Turn off any channels associated with the midiNote
      }
    }
  },
  patch_all_off(patch_id: number) {
    for (let ch = 0; ch < YM3812_NUM_CHANNELS; ch++) {
      if (channels[ch].patch_id === patch_id) {
        channels[ch].state_change_timestamp = Date.now(); // Save the time that the state changed
        channels[ch].note_state = false; // Indicate that the note is currently off
        this.reg_ch_keyon(ch, 0); // Turn off any channels associated with the midiNote
      }
    }
  },
  patch_update(patch_id: number) {
    // Update the patch data of any active channels assocaited with the patch
    for (let ch = 0; ch < YM3812_NUM_CHANNELS; ch++) {
      // Loop through each channel
      if (channels[ch].patch_id == patch_id) this.ch_send_patch(ch, patch_id); // If the channel uses the patch, update the patch data on the chip
    }
  },
};

export default YM3812;
