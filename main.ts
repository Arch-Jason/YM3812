import midi = require("@julusian/midi");
import YM3812 from "./YM3812";

let channel_patch_map = Array(16).fill(0); // 默认都用 patch 0

// 创建 MIDI 输入实例
const input = new midi.Input();

// 打印可用的输入端口
const portCount = input.getPortCount();
console.log("Available MIDI input ports:");
for (let i = 0; i < portCount; i++) {
  console.log(`${i}: ${input.getPortName(i)}`);
}

// 打开第一个端口（可改成你想要的）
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
          YM3812.patch_note_on(channel_patch_map[channel], note);
        }
        break;

      case 0x80: // Note Off
        YM3812.patch_note_off(channel_patch_map[channel], note);
        break;

      case 0xb0: // Control Change
        if (note === 0) {
          console.log(`Bank Select MSB: ${velocity}`);
          // 保存 bank[channel].msb = velocity
        } else if (note === 32) {
          console.log(`Bank Select LSB: ${velocity}`);
          // 保存 bank[channel].lsb = velocity
        } else {
          console.log(
            `ControlChange: control=${note}, value=${velocity}, channel=${channel}`
          );
        }
        break;

      case 0xc0: // Program Change
        console.log(`ProgramChange: channel=${channel}, program=${note}`);
        channel_patch_map[channel] = note; // 结合 bank 信息来选真正的 patch
        break;

      default:
        // 其它消息：Pitch Bend, Aftertouch, SysEx 等
        break;
    }
  });
} else {
  console.error("No MIDI input ports available.");
}
