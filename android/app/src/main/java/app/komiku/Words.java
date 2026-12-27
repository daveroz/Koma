package app.komiku;

import com.google.mlkit.common.model.DownloadConditions;
import com.google.mlkit.nl.translate.Translation;
import com.google.mlkit.nl.translate.Translator;
import com.google.mlkit.nl.translate.TranslatorOptions;

import java.util.HashMap;
import java.util.Map;
import java.util.function.Consumer;

/**
 * What the services wrote, put into the app's language by ML Kit, Google's translator on the phone: once its words are
 * there (about 30 MB, fetched once, over Wi-Fi) nothing leaves the phone.
 */
final class Words {
    private static final Map<String, Translator> translators = new HashMap<>();

    private Words() {}

    /** `then` gets the text in the other language, or '' when it couldn't be put into it. */
    static void translate(String text, String from, String to, Consumer<String> then) {
        try {
            Translator t;
            synchronized (translators) {
                t = translators.computeIfAbsent(from + to, (k) -> Translation.getClient(
                        new TranslatorOptions.Builder().setSourceLanguage(from).setTargetLanguage(to).build()));
            }
            t.downloadModelIfNeeded(new DownloadConditions.Builder().requireWifi().build())
                    .onSuccessTask((done) -> t.translate(text))
                    .addOnSuccessListener(then::accept).addOnFailureListener((e) -> then.accept(""));
        } catch (RuntimeException e) {
            then.accept("");
        }
    }
}
