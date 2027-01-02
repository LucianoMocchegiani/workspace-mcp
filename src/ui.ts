      } else {
        // colisión en copy: nombre único tipo "file (copy).txt" en vez de fallar
        let d = destAllowed;
        if (await fileExists(d)) {
          const dot = d.lastIndexOf('.');
          const stem = dot > 0 ? d.slice(0, dot) : d;
          const ext = dot > 0 ? d.slice(dot) : '';
          let i = 2;
          do { d = await resolveAllowed(`${stem} (copy${i > 2 ? ' ' + i : ''})${ext}`, { write: true }); i++; } while (await fileExists(d));
        }
        await cp(item.path, d, { recursive: true });
      }