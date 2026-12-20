"""Versione legacy Python/Streamlit disabilitata."""

MESSAGE = (
    "La vecchia versione Python/Streamlit di Immobiliare è stata disabilitata "
    "perché conteneva calcoli superati e non più manutenuti. "
    "Usa la nuova app avviandola con avvia.bat (Windows), ./avvia.sh (Linux) "
    "oppure `npm run desktop:dev`. "
    "I sorgenti storici originali restano archiviati in docs/migrazione/legacy-v1.zip."
)


def main():
    try:
        from streamlit.runtime.scriptrunner import get_script_run_ctx
        if get_script_run_ctx() is not None:
            import streamlit as st
            st.error(MESSAGE)
            st.stop()
            return
    except ImportError:
        pass
    raise SystemExit(MESSAGE)


if __name__ == "__main__":
    main()
