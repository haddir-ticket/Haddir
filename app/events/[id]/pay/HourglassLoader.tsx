"use client";

/*
Source and license: Original by UI Moments · MIT

MIT License

Copyright (c) 2026 guanmo-ai

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/

import styles from "./pay.module.css";

export default function HourglassLoader() {
  return (
    <div className={styles.hourglassWrap} role="status" aria-label="جارٍ تأكيد الحجز">
      <span className={styles.sandTurn} aria-hidden="true">
        <span className={`${styles.cap} ${styles.capTop}`} />
        <span className={`${styles.cap} ${styles.capBottom}`} />
        <span className={`${styles.bulb} ${styles.bulbTop}`} />
        <span className={`${styles.bulb} ${styles.bulbBottom}`} />
        <span className={`${styles.sand} ${styles.sandTop}`} />
        <span className={`${styles.sand} ${styles.sandBottom}`} />
        <span className={styles.stream} />
      </span>
    </div>
  );
}
