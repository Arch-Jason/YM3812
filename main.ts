import YM3812 from "./YM3812";

// 模拟 Arduino delay
function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  // 初始化 patch
  for (let ch = 0; ch < 9; ch++) {
    // feedback / algorithm
    YM3812.reg_ch_feedback(ch, 0x0);
    YM3812.reg_ch_connect(ch, 0x1); // 1 = additive, 0 = FM

    // Operator 1
    YM3812.reg_op_attack(ch, 0, 0xB);
    YM3812.reg_op_decay(ch, 0, 0x6);
    YM3812.reg_op_sustain(ch, 0, 0xA);
    YM3812.reg_op_release(ch, 0, 0x2);
    YM3812.reg_op_level(ch, 0, 0x00);
    YM3812.reg_op_waveform(ch, 0, 0x1);

    // Operator 2
    YM3812.reg_op_attack(ch, 1, 0xB);
    YM3812.reg_op_decay(ch, 1, 0x6);
    YM3812.reg_op_sustain(ch, 1, 0xA);
    YM3812.reg_op_release(ch, 1, 0x2);
    YM3812.reg_op_level(ch, 1, 0x00);
    YM3812.reg_op_waveform(ch, 1, 0x1);
  }

  await delay(1000);

  let count = 0;

  while (true) {
    // 关掉前4个channel
    for (let ch = 0; ch < 4; ch++) {
      YM3812.reg_ch_keyon(ch, 0);
    }

    // 设置频率 (F A C E) 全部在第4个八度
    YM3812.reg_ch_freq(0, 4, 0x1c9); // F
    YM3812.reg_ch_freq(1, 4, 0x240); // A
    YM3812.reg_ch_freq(2, 4, 0x2ad); // C
    YM3812.reg_ch_freq(3, 4, 0x360); // E

    // 依次开音
    for (let ch = 0; ch < 4; ch++) {
      YM3812.reg_ch_keyon(ch, 1);
      await delay(100);
    }
    await delay(1000);

    // 全部关掉
    for (let ch = 0; ch < 4; ch++) {
      YM3812.reg_ch_keyon(ch, 0);
    }

    // 一起开音 (和弦)
    for (let ch = 0; ch < 4; ch++) {
      YM3812.reg_ch_keyon(ch, 1);
    }
    await delay(1000);

    count = (count + 4) % 16;

    // 修改 sustain
    for (let ch = 0; ch < 4; ch++) {
      YM3812.reg_op_sustain(ch, 0, 16 - count);
      YM3812.reg_op_sustain(ch, 1, 16 - count);
    }
  }
}

// 运行
main().catch(console.error);
