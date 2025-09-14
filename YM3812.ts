import * as fs from "fs";

const FRQ_SCALE = [
  0x0ad, 0x0b7, 0x0c2, 0x0cd, 0x0d9, 0x0e6, 0x0f4, 0x102, 0x112, 0x122, 0x133, 0x145,
  0x159, 0x16d, 0x183, 0x19a, 0x1b2, 0x1cc, 0x1e8, 0x205, 0x224, 0x244, 0x267, 0x28b,
  0x2b2, 0x2db, 0x306, 0x334, 0x365, 0x399, 0x3cf
];

// 寄存器镜像
let reg: number[] = new Array(255).fill(0);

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
  reg[addr] = ((reg[addr] || 0) & (~(mask << offset))) | ((new_val & mask) << offset);
  return reg[addr];
}

const filePath = "/home/jason/Documents/dosbox/commands.txt";
function send_data(addr: number, val: number) {
  const line = `${addr.toString(16)} ${val.toString(16)}\r\n`;
  fs.appendFileSync(filePath, line);
  console.log("Send:", line.trim());
}

const YM3812 = {
  /***********************
   * 全局寄存器
   ***********************/
  reg_waveset: (val: number) =>
    send_data(0x01, set_bits(0x01, 0b00000001, 5, val)),

  /***********************
   * Channel 控制
   ***********************/
  reg_ch_freq: (ch: number, block: number, fnum: number) => {
    send_data(0xA0 + ch, fnum & 0xff);
    send_data(
      0xB0 + ch,
      set_bits(0xB0 + ch, 0xff, 0, ((fnum >> 8) & 3) | (block << 2))
    );
  },
  reg_ch_keyon: (ch: number, val: number) =>
    send_data(0xB0 + ch, set_bits(0xB0 + ch, 0b1, 5, val)),
  reg_ch_feedback: (ch: number, val: number) =>
    send_data(0xC0 + ch, set_bits(0xC0 + ch, 0b111, 1, val)),
  reg_ch_connect: (ch: number, val: number) =>
    send_data(0xC0 + ch, set_bits(0xC0 + ch, 0b1, 0, val)),

  /***********************
   * Operator 控制
   * (ch: 0-8, op: 0=mod, 1=car)
   ***********************/
  reg_op_attack: (ch: number, op: number, val: number) =>
    send_data(0x60 + op_map[ch][op], set_bits(0x60 + op_map[ch][op], 0b1111, 4, val)),
  reg_op_decay: (ch: number, op: number, val: number) =>
    send_data(0x60 + op_map[ch][op], set_bits(0x60 + op_map[ch][op], 0b1111, 0, val)),

  reg_op_sustain: (ch: number, op: number, val: number) =>
    send_data(0x80 + op_map[ch][op], set_bits(0x80 + op_map[ch][op], 0b1111, 4, val)),
  reg_op_release: (ch: number, op: number, val: number) =>
    send_data(0x80 + op_map[ch][op], set_bits(0x80 + op_map[ch][op], 0b1111, 0, val)),

  reg_op_level: (ch: number, op: number, val: number) =>
    send_data(0x40 + op_map[ch][op], set_bits(0x40 + op_map[ch][op], 0b111111, 0, val)),

  reg_op_waveform: (ch: number, op: number, val: number) =>
    send_data(0xE0 + op_map[ch][op], set_bits(0xE0 + op_map[ch][op], 0b11, 0, val)),
};

export default YM3812;
