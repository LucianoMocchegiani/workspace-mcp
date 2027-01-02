        // colisión en copy: nombre único tipo "file (copy).txt" en vez de fallar
        let d = destAllowed;
        if (await fileExists(d)) {
          const m = d.match(/^(.*?)(\\.[^./]+)?$/)!,
          let i = 2;