require('dotenv').config();
const bcrypt = require('bcrypt');
const mongoose = require('mongoose');
const Persona = require('../models/persona.model.js');

function askInput(prompt, hidden = false) {
  const { stdin, stdout } = process;

  if (!stdin.isTTY || typeof stdin.setRawMode !== 'function') {
    return Promise.reject(new Error('Ejecuta este script desde una terminal interactiva.'));
  }

  return new Promise((resolve, reject) => {
    let value = '';

    const cleanup = () => {
      stdin.off('data', onData);
      stdin.setRawMode(false);
      stdout.write('\n');
    };

    const onData = (key) => {
      for (const character of key.toString('utf8')) {
        if (character === '\u0003') {
          cleanup();
          reject(new Error('Operación cancelada.'));
          return;
        }
        if (character === '\r' || character === '\n') {
          cleanup();
          resolve(value);
          return;
        }
        if (character === '\u007f' || character === '\b') {
          value = value.slice(0, -1);
          if (!hidden) stdout.write('\b \b');
        } else if (character >= ' ') {
          value += character;
          if (!hidden) stdout.write(character);
        }
      }
    };

    stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.on('data', onData);
  });
}

async function resetPassword() {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI no está configurada en BackendTurnos/.env.');
  }
  if (!process.stdin.isTTY) {
    throw new Error('Abre una terminal interactiva y ejecuta este script desde ella.');
  }

  const email = (await askInput('Correo de la cuenta: ')).trim().toLowerCase();

  if (!email) {
    throw new Error('Debes ingresar el correo de la cuenta.');
  }

  const password = await askInput('Nueva contraseña: ', true);
  const confirmation = await askInput('Confirma la nueva contraseña: ', true);

  if (!password) {
    throw new Error('La contraseña no puede estar vacía.');
  }
  if (password !== confirmation) {
    throw new Error('Las contraseñas no coinciden.');
  }

  await mongoose.connect(process.env.MONGODB_URI);
  const hashedPassword = await bcrypt.hash(password, 10);
  const result = await Persona.updateOne({ email }, { $set: { password: hashedPassword } });

  if (result.matchedCount === 0) {
    throw new Error('No se encontró una cuenta con ese correo.');
  }

  console.log('Contraseña restablecida. Ya puedes iniciar sesión.');
}

resetPassword()
  .catch((error) => {
    console.error(`No se pudo restablecer la contraseña: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
