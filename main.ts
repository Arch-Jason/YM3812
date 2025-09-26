import midi = require("@julusian/midi");
import YM3812, { DRUM_CHANNEL, FIRST_DRUM_NOTE, NUM_DRUMS, NUM_MELODIC } from "./YM3812";

let channel_patch_map = Array(16).fill(0); // 默认都用 patch 0

// 用来追踪当前活跃的鼓 note
// key = midi note, value = { ch: 声道号, backup: 原旋律 patch }
let activeDrums: Record<number, { ch: number, backup: number }> = {};

// 创建 MIDI 输入实例
const input = new midi.Input();

// 打印可用的输入端口
const portCount = input.getPortCount();
console.log("Available MIDI input ports:");
for (let i = 0; i < portCount; i++) {
  console.log(`${i}: ${input.getPortName(i)}`);
}

if (portCount > 0) {
  input.openPort(0);
  console.log(`Opened MIDI port 0: ${input.getPortName(0)}`);

  // 监听所有消息
  input.on("message", (deltaTime: number, message: number[]) => {
    const [status, note, velocity] = message;

    const command = status & 0xf0; // 提取命令类型
    const channel = status & 0x0f; // 提取通道

    switch (command) {
      case 0x90: // Note On
        if (velocity > 0) {
          const aug_velocity = Math.min(127, Math.trunc(velocity * 2));
          if (channel + 1 === DRUM_CHANNEL) {
            // 计算鼓对应的 patch
            const drumIndex = (note - FIRST_DRUM_NOTE) % NUM_DRUMS + NUM_MELODIC;
            // 分配一个声道
            const ch = YM3812.get_next_ch();
            // 保存这个 note 的信息（用于 Note Off 恢复）
            activeDrums[note] = {
              ch,
              backup: channel_patch_map[ch],
            };
            // 设置 patch 并开音
            channel_patch_map[ch] = drumIndex;
            YM3812.patch_note_on(drumIndex, 1, aug_velocity);
            break;
          }
          // 普通旋律
          YM3812.patch_note_on(channel_patch_map[channel], note, aug_velocity);

          console.log(`Channel: ${channel}, Note: ${note}, Velocity: ${aug_velocity}`)
        }
        break;

      case 0x80: // Note Off
        if (channel + 1 === DRUM_CHANNEL) {
          const drum = activeDrums[note];
          if (drum) {
            // 恢复原始旋律 patch
            channel_patch_map[drum.ch] = drum.backup;
            // 关掉这个鼓
            YM3812.patch_note_off(drum.ch, channel_patch_map[drum.ch], 1);
            delete activeDrums[note];
          }
          break;
        }
        // 普通旋律
        YM3812.patch_note_off(null, channel_patch_map[channel], note);
        break;

      case 0xb0: // Control Change
        if (note === 0) {
          console.log(`Bank Select MSB: ${velocity}`);
        } else if (note === 32) {
          console.log(`Bank Select LSB: ${velocity}`);
        } else {
          console.log(
            `ControlChange: control=${note}, value=${velocity}, channel=${channel}`
          );
        }
        break;

      case 0xc0: // Program Change
        console.log(`ProgramChange: channel=${channel}, program=${note}`);
        channel_patch_map[channel] = note;
        break;

      default:
        // 其它消息：Pitch Bend, Aftertouch, SysEx 等
        break;
    }
  });
} else {
  console.error("No MIDI input ports available.");
}
