from pathlib import Path

from ml.prepare_generated_images import generator_from_filename


def test_generator_is_preserved_from_export_filename():
    assert generator_from_filename(Path("ChatGPT Image Jul 14.png")) == "chatgpt"
    assert generator_from_filename(Path("chatgpt_variant.jpeg")) == "chatgpt"
    assert generator_from_filename(Path("Hand_forming_letter_V.jpeg")) == "gemini"
